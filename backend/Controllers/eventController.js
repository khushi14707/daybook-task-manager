const db = require("../db");
const { getLocalDateStr, timeRangesOverlap } = require("../utils/helpers");
const { logActivity } = require("../utils/activity");

exports.getEvents = (req, res) => {
  try {
    const events = db
      .prepare("SELECT * FROM calendar_events WHERE user_id = ? ORDER BY start_date ASC, start_time ASC")
      .all(req.userId);
    res.json(events);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getUnifiedSchedule = (req, res) => {
  try {
    const { start, end } = req.query;
    const today = getLocalDateStr();

    let eventsSql = "SELECT * FROM calendar_events WHERE user_id = ?";
    const eventParams = [req.userId];
    if (start && end) {
      eventsSql += " AND start_date <= ? AND end_date >= ?";
      eventParams.push(end, start);
    }
    eventsSql += " ORDER BY start_date ASC, start_time ASC";

    const events = db.prepare(eventsSql).all(...eventParams);

    const tasks = db
      .prepare(
        `SELECT id, title, description, priority, status, category,
                due_date AS dueDate, scheduled_date AS scheduledDate,
                scheduled_start AS scheduledStart, scheduled_end AS scheduledEnd,
                estimated_minutes AS estimatedMinutes
         FROM tasks
         WHERE user_id = ? AND deleted = 0
         ORDER BY due_date ASC`
      )
      .all(req.userId);

    // Detect time-block conflicts per date across events + scheduled tasks
    const conflictsByDate = {};
    const blocks = [
      ...events.map((e) => ({
        date: e.start_date,
        id: `event-${e.id}`,
        title: e.title,
        start: e.start_time,
        end: e.end_time,
      })),
      ...tasks
        .filter((t) => t.scheduledDate && t.scheduledStart && t.scheduledEnd)
        .map((t) => ({
          date: t.scheduledDate,
          id: `task-${t.id}`,
          title: t.title,
          start: t.scheduledStart,
          end: t.scheduledEnd,
        })),
    ];

    for (let i = 0; i < blocks.length; i++) {
      for (let j = i + 1; j < blocks.length; j++) {
        if (
          blocks[i].date === blocks[j].date &&
          timeRangesOverlap(blocks[i].start, blocks[i].end, blocks[j].start, blocks[j].end)
        ) {
          if (!conflictsByDate[blocks[i].date]) conflictsByDate[blocks[i].date] = [];
          conflictsByDate[blocks[i].date].push({
            a: blocks[i].title,
            b: blocks[j].title,
            window: `${blocks[i].start}–${blocks[i].end}`,
          });
        }
      }
    }

    const upcomingEvents = events.filter((e) => e.end_date >= today).slice(0, 10);
    const upcomingDeadlines = tasks
      .filter((t) => t.status !== "Completed" && t.dueDate && t.dueDate >= today)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 10);

    res.json({ events, tasks, upcomingEvents, upcomingDeadlines, conflictsByDate });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createEvent = (req, res) => {
  try {
    const {
      title,
      description,
      startDate,
      endDate,
      startTime,
      endTime,
      location,
      category,
      reminderMinutes,
    } = req.body;

    if (!title?.trim()) return res.status(400).json({ message: "Event title is required" });
    if (!startDate) return res.status(400).json({ message: "Start date is required" });

    const finalEnd = endDate && endDate >= startDate ? endDate : startDate;
    const sTime = startTime || "09:00";
    const eTime = endTime || "10:00";
    if (finalEnd === startDate && sTime >= eTime) {
      return res.status(400).json({ message: "End time must be after start time" });
    }

    const result = db
      .prepare(
        `INSERT INTO calendar_events
          (user_id, title, description, start_date, end_date, start_time, end_time, location, category, reminder_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.userId,
        title.trim(),
        description || "",
        startDate,
        finalEnd,
        sTime,
        eTime,
        location || "",
        category || "Meeting",
        Number.isFinite(Number(reminderMinutes)) ? Number(reminderMinutes) : 30
      );

    const created = db.prepare("SELECT * FROM calendar_events WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.userId, null, "created", `Scheduled event "${created.title}" on ${created.start_date}`);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateEvent = (req, res) => {
  try {
    const ev = db
      .prepare("SELECT * FROM calendar_events WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!ev) return res.status(404).json({ message: "Event not found" });

    const {
      title,
      description,
      startDate,
      endDate,
      startTime,
      endTime,
      location,
      category,
      reminderMinutes,
    } = req.body;

    const nextStart = startDate ?? ev.start_date;
    const nextEnd = endDate ?? ev.end_date;
    const nextStartTime = startTime ?? ev.start_time;
    const nextEndTime = endTime ?? ev.end_time;

    if (nextEnd < nextStart) {
      return res.status(400).json({ message: "End date cannot be before start date" });
    }
    if (nextStart === nextEnd && nextStartTime >= nextEndTime) {
      return res.status(400).json({ message: "End time must be after start time" });
    }

    db.prepare(
      `UPDATE calendar_events
       SET title = ?, description = ?, start_date = ?, end_date = ?, start_time = ?, end_time = ?,
           location = ?, category = ?, reminder_minutes = ?
       WHERE id = ?`
    ).run(
      title !== undefined ? title.trim() || ev.title : ev.title,
      description ?? ev.description,
      nextStart,
      nextEnd,
      nextStartTime,
      nextEndTime,
      location ?? ev.location,
      category ?? ev.category,
      reminderMinutes ?? ev.reminder_minutes,
      ev.id
    );

    const updated = db.prepare("SELECT * FROM calendar_events WHERE id = ?").get(ev.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteEvent = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM calendar_events WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Event not found" });
    res.json({ message: "Event deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
