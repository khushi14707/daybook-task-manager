const db = require("../db");
const { getLocalDateStr, timeRangesOverlap } = require("../utils/helpers");
const { logActivity } = require("../utils/activity");

exports.getMyDay = (req, res) => {
  try {
    const date = req.query.date || getLocalDateStr();

    const plan =
      db.prepare("SELECT * FROM daily_plans WHERE user_id = ? AND plan_date = ?").get(req.userId, date) || {
        plan_date: date,
        morning_note: "",
        afternoon_note: "",
        evening_note: "",
        reflection: "",
        summary: "",
      };

    const priorities = db
      .prepare(
        `SELECT dp.*, t.status AS taskStatus, t.priority AS taskPriority
         FROM daily_priorities dp
         LEFT JOIN tasks t ON t.id = dp.task_id
         WHERE dp.user_id = ? AND dp.plan_date = ?
         ORDER BY dp.position ASC, dp.id ASC`
      )
      .all(req.userId, date);

    const scheduledItems = db
      .prepare(
        `SELECT si.*, t.status AS taskStatus, t.priority AS taskPriority, t.category AS taskCategory
         FROM scheduled_items si
         LEFT JOIN tasks t ON t.id = si.task_id
         WHERE si.user_id = ? AND si.schedule_date = ?
         ORDER BY si.start_time ASC`
      )
      .all(req.userId, date);

    const tasksForDay = db
      .prepare(
        `SELECT id, title, priority, status, category, due_date AS dueDate,
                scheduled_date AS scheduledDate, scheduled_start AS scheduledStart,
                scheduled_end AS scheduledEnd, day_period AS dayPeriod, estimated_minutes AS estimatedMinutes
         FROM tasks
         WHERE user_id = ? AND deleted = 0 AND (due_date = ? OR scheduled_date = ?)
         ORDER BY CASE priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, created_at DESC`
      )
      .all(req.userId, date, date);

    const unfinishedCarryForward = db
      .prepare(
        `SELECT id, title, priority, status, category, due_date AS dueDate, scheduled_date AS scheduledDate
         FROM tasks
         WHERE user_id = ? AND deleted = 0 AND status != 'Completed'
           AND ((due_date != '' AND due_date < ?) OR (scheduled_date != '' AND scheduled_date < ?))
         ORDER BY due_date ASC`
      )
      .all(req.userId, date, date);

    const eventsToday = db
      .prepare(
        `SELECT * FROM calendar_events
         WHERE user_id = ? AND start_date <= ? AND end_date >= ?
         ORDER BY start_time ASC`
      )
      .all(req.userId, date, date);

    const completedTasksCount = tasksForDay.filter((t) => t.status === "Completed").length;
    const totalTasksCount = tasksForDay.length;

    res.json({
      date,
      plan,
      priorities,
      scheduledItems,
      tasksForDay,
      unfinishedCarryForward,
      eventsToday,
      dailySummary: {
        totalTasks: totalTasksCount,
        completedTasks: completedTasksCount,
        pendingTasks: totalTasksCount - completedTasksCount,
        prioritiesDone: priorities.filter((p) => p.completed === 1).length,
        prioritiesTotal: priorities.length,
        scheduledBlocks: scheduledItems.length,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.saveDailyPlan = (req, res) => {
  try {
    const { date, morningNote, afternoonNote, eveningNote, reflection, summary } = req.body;
    const planDate = date || getLocalDateStr();

    db.prepare(
      `INSERT INTO daily_plans (user_id, plan_date, morning_note, afternoon_note, evening_note, reflection, summary, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id, plan_date) DO UPDATE SET
         morning_note = excluded.morning_note,
         afternoon_note = excluded.afternoon_note,
         evening_note = excluded.evening_note,
         reflection = excluded.reflection,
         summary = excluded.summary,
         updated_at = CURRENT_TIMESTAMP`
    ).run(
      req.userId,
      planDate,
      morningNote ?? "",
      afternoonNote ?? "",
      eveningNote ?? "",
      reflection ?? "",
      summary ?? ""
    );

    const updated = db
      .prepare("SELECT * FROM daily_plans WHERE user_id = ? AND plan_date = ?")
      .get(req.userId, planDate);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.addPriority = (req, res) => {
  try {
    const { date, title, taskId } = req.body;
    const planDate = date || getLocalDateStr();
    if (!title?.trim()) return res.status(400).json({ message: "Priority title is required" });

    const count = db
      .prepare("SELECT COUNT(*) AS cnt FROM daily_priorities WHERE user_id = ? AND plan_date = ?")
      .get(req.userId, planDate).cnt;
    if (count >= 3) {
      return res.status(400).json({ message: "Top 3 priorities limit reached for this day" });
    }

    let validTaskId = null;
    if (taskId) {
      const task = db.prepare("SELECT id FROM tasks WHERE id = ? AND user_id = ?").get(taskId, req.userId);
      if (!task) return res.status(404).json({ message: "Task not found" });
      validTaskId = task.id;
    }

    const result = db
      .prepare(
        "INSERT INTO daily_priorities (user_id, plan_date, title, task_id, position) VALUES (?, ?, ?, ?, ?)"
      )
      .run(req.userId, planDate, title.trim(), validTaskId, count);

    const created = db.prepare("SELECT * FROM daily_priorities WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updatePriority = (req, res) => {
  try {
    const item = db
      .prepare("SELECT * FROM daily_priorities WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!item) return res.status(404).json({ message: "Priority not found" });

    const { title, completed } = req.body;
    db.prepare("UPDATE daily_priorities SET title = ?, completed = ? WHERE id = ?").run(
      title !== undefined ? title.trim() : item.title,
      completed !== undefined ? (completed ? 1 : 0) : item.completed,
      item.id
    );

    const updated = db.prepare("SELECT * FROM daily_priorities WHERE id = ?").get(item.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deletePriority = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM daily_priorities WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Priority not found" });
    res.json({ message: "Priority removed" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.scheduleSlot = (req, res) => {
  try {
    const { taskId, date, startTime, endTime, period, blockTitle, allowConflict } = req.body;
    const scheduleDate = date || getLocalDateStr();
    if (!startTime || !endTime) {
      return res.status(400).json({ message: "Start time and end time are required" });
    }
    if (startTime >= endTime) {
      return res.status(400).json({ message: "End time must be after start time" });
    }

    let resolvedTitle = blockTitle?.trim() || "";
    let validTaskId = null;
    if (taskId) {
      const task = db
        .prepare("SELECT id, title FROM tasks WHERE id = ? AND user_id = ? AND deleted = 0")
        .get(taskId, req.userId);
      if (!task) return res.status(404).json({ message: "Task not found" });
      validTaskId = task.id;
      resolvedTitle = resolvedTitle || task.title;
    }
    if (!resolvedTitle) return res.status(400).json({ message: "Block title is required" });

    // Conflict detection against existing scheduled items and events
    const existingBlocks = db
      .prepare("SELECT id, block_title, start_time, end_time FROM scheduled_items WHERE user_id = ? AND schedule_date = ?")
      .all(req.userId, scheduleDate);
    const existingEvents = db
      .prepare("SELECT id, title, start_time, end_time FROM calendar_events WHERE user_id = ? AND start_date <= ? AND end_date >= ?")
      .all(req.userId, scheduleDate, scheduleDate);

    const conflicts = [
      ...existingBlocks
        .filter((b) => timeRangesOverlap(startTime, endTime, b.start_time, b.end_time))
        .map((b) => ({ type: "schedule", title: b.block_title, startTime: b.start_time, endTime: b.end_time })),
      ...existingEvents
        .filter((ev) => timeRangesOverlap(startTime, endTime, ev.start_time, ev.end_time))
        .map((ev) => ({ type: "event", title: ev.title, startTime: ev.start_time, endTime: ev.end_time })),
    ];

    if (conflicts.length > 0 && !allowConflict) {
      return res.status(409).json({
        message: `Time slot conflicts with "${conflicts[0].title}" (${conflicts[0].startTime}–${conflicts[0].endTime})`,
        conflicts,
      });
    }

    const hour = Number(startTime.split(":")[0]);
    const derivedPeriod = period || (hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening");

    const tx = db.transaction(() => {
      const ins = db
        .prepare(
          "INSERT INTO scheduled_items (user_id, task_id, schedule_date, start_time, end_time, period, block_title) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .run(req.userId, validTaskId, scheduleDate, startTime, endTime, derivedPeriod, resolvedTitle);

      if (validTaskId) {
        db.prepare(
          "UPDATE tasks SET scheduled_date = ?, scheduled_start = ?, scheduled_end = ?, day_period = ? WHERE id = ?"
        ).run(scheduleDate, startTime, endTime, derivedPeriod, validTaskId);
      }
      return ins.lastInsertRowid;
    });

    const newId = tx();
    const created = db.prepare("SELECT * FROM scheduled_items WHERE id = ?").get(newId);
    res.status(201).json({ ...created, conflicts });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteScheduledSlot = (req, res) => {
  try {
    const slot = db
      .prepare("SELECT * FROM scheduled_items WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!slot) return res.status(404).json({ message: "Scheduled item not found" });

    db.transaction(() => {
      db.prepare("DELETE FROM scheduled_items WHERE id = ?").run(slot.id);
      if (slot.task_id) {
        db.prepare(
          "UPDATE tasks SET scheduled_date = '', scheduled_start = '', scheduled_end = '', day_period = '' WHERE id = ? AND user_id = ?"
        ).run(slot.task_id, req.userId);
      }
    })();

    res.json({ message: "Removed from schedule" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.carryForwardTasks = (req, res) => {
  try {
    const { taskIds, targetDate } = req.body;
    const date = targetDate || getLocalDateStr();
    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return res.status(400).json({ message: "No tasks selected to carry forward" });
    }
    const placeholders = taskIds.map(() => "?").join(",");
    const result = db
      .prepare(
        `UPDATE tasks SET due_date = ?, scheduled_date = ?
         WHERE user_id = ? AND deleted = 0 AND status != 'Completed' AND id IN (${placeholders})`
      )
      .run(date, date, req.userId, ...taskIds);

    logActivity(req.userId, null, "updated", `Carried forward ${result.changes} task(s) to ${date}`);
    res.json({ message: `Carried forward ${result.changes} task(s)`, count: result.changes });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
