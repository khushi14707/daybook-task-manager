const db = require("../db");
const { getLocalDateStr, addDays } = require("../utils/helpers");
const { logActivity } = require("../utils/activity");

const computeHabitStats = (habit, logs) => {
  const today = getLocalDateStr();
  const completedSet = new Set(logs.filter((l) => l.completed === 1).map((l) => l.log_date));

  // Current streak
  let streak = 0;
  let cursor = today;
  if (!completedSet.has(cursor)) {
    cursor = addDays(today, -1);
  }
  while (completedSet.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  // Last 7 days & last 30 days
  let last7 = 0;
  let last30 = 0;
  let missedLast7 = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i);
    const hit = completedSet.has(d);
    if (hit) last30 += 1;
    if (i < 7) {
      if (hit) last7 += 1;
      else if (i > 0) missedLast7 += 1; // exclude today from missed
    }
  }

  return {
    completedToday: completedSet.has(today),
    streak,
    weeklyCount: last7,
    weeklyRate: Math.round((last7 / 7) * 100),
    monthlyCount: last30,
    monthlyRate: Math.round((last30 / 30) * 100),
    missedLast7,
    completedDates: Array.from(completedSet).sort(),
  };
};

exports.getHabits = (req, res) => {
  try {
    const habits = db
      .prepare("SELECT * FROM habits WHERE user_id = ? AND archived = 0 ORDER BY created_at DESC")
      .all(req.userId);

    const today = getLocalDateStr();
    const startWindow = addDays(today, -90);

    const logs = db
      .prepare("SELECT * FROM habit_logs WHERE user_id = ? AND log_date >= ?")
      .all(req.userId, startWindow);

    const logsByHabit = new Map();
    for (const l of logs) {
      if (!logsByHabit.has(l.habit_id)) logsByHabit.set(l.habit_id, []);
      logsByHabit.get(l.habit_id).push(l);
    }

    const enriched = habits.map((h) => ({
      ...h,
      stats: computeHabitStats(h, logsByHabit.get(h.id) || []),
    }));

    // Build aggregate 30-day heatmap across all active habits
    const heatmap = [];
    for (let i = 29; i >= 0; i--) {
      const d = addDays(today, -i);
      const count = logs.filter((l) => l.log_date === d && l.completed === 1).length;
      heatmap.push({ date: d, count, totalHabits: habits.length });
    }

    res.json({ habits: enriched, heatmap });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createHabit = (req, res) => {
  try {
    const { title, description, frequencyType, targetDays, weeklyTarget, reminderTime, color } = req.body;
    if (!title?.trim()) return res.status(400).json({ message: "Habit title is required" });

    const result = db
      .prepare(
        `INSERT INTO habits (user_id, title, description, frequency_type, target_days, weekly_target, reminder_time, color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.userId,
        title.trim(),
        description || "",
        frequencyType || "Daily",
        targetDays || "Mon,Tue,Wed,Thu,Fri,Sat,Sun",
        Number(weeklyTarget) || 7,
        reminderTime || "09:00",
        color || "#6c5ce7"
      );

    const created = db.prepare("SELECT * FROM habits WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.userId, null, "created", `Created habit "${created.title}"`);
    res.status(201).json({ ...created, stats: computeHabitStats(created, []) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateHabit = (req, res) => {
  try {
    const habit = db
      .prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!habit) return res.status(404).json({ message: "Habit not found" });

    const { title, description, frequencyType, targetDays, weeklyTarget, reminderTime, color, archived } = req.body;
    db.prepare(
      `UPDATE habits
       SET title = ?, description = ?, frequency_type = ?, target_days = ?, weekly_target = ?,
           reminder_time = ?, color = ?, archived = ?
       WHERE id = ?`
    ).run(
      title !== undefined ? title.trim() : habit.title,
      description ?? habit.description,
      frequencyType ?? habit.frequency_type,
      targetDays ?? habit.target_days,
      weeklyTarget ?? habit.weekly_target,
      reminderTime ?? habit.reminder_time,
      color ?? habit.color,
      archived !== undefined ? (archived ? 1 : 0) : habit.archived,
      habit.id
    );

    const updated = db.prepare("SELECT * FROM habits WHERE id = ?").get(habit.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.toggleHabitLog = (req, res) => {
  try {
    const habit = db
      .prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!habit) return res.status(404).json({ message: "Habit not found" });

    const logDate = req.body.date || getLocalDateStr();
    const existing = db
      .prepare("SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ?")
      .get(habit.id, logDate);

    if (existing) {
      db.prepare("DELETE FROM habit_logs WHERE id = ?").run(existing.id);
      return res.json({ completed: false, date: logDate });
    }

    db.prepare("INSERT INTO habit_logs (habit_id, user_id, log_date, completed, note) VALUES (?, ?, ?, 1, ?)").run(
      habit.id,
      req.userId,
      logDate,
      req.body.note || ""
    );
    logActivity(req.userId, null, "completed", `Checked off habit "${habit.title}" (${logDate})`);
    res.json({ completed: true, date: logDate });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteHabit = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM habits WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Habit not found" });
    res.json({ message: "Habit deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
