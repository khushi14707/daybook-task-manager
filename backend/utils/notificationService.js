const db = require("../db");
const { getLocalDateStr, addDays } = require("./helpers");

const ensurePreferences = (userId) => {
  db.prepare(
    "INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)"
  ).run(userId);
  return db
    .prepare("SELECT * FROM notification_preferences WHERE user_id = ?")
    .get(userId);
};

const upsertNotification = (userId, type, refKey, title, message, scheduledFor) => {
  db.prepare(
    `INSERT OR IGNORE INTO notifications (user_id, type, ref_key, title, message, scheduled_for)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, type, refKey, title, message, scheduledFor);
};

const syncNotificationsForUser = (userId) => {
  const prefs = ensurePreferences(userId);
  const today = getLocalDateStr();
  const soon = addDays(today, 3);
  const nowHHMM = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;

  // 1. Task deadlines (overdue or due today)
  if (prefs.task_deadlines) {
    const dueTasks = db
      .prepare(
        `SELECT id, title, due_date, priority FROM tasks
         WHERE user_id = ? AND deleted = 0 AND status != 'Completed' AND due_date != '' AND due_date <= ?`
      )
      .all(userId, today);

    for (const t of dueTasks) {
      const overdue = t.due_date < today;
      upsertNotification(
        userId,
        "task",
        `task-${t.id}-${t.due_date}-${today}`,
        overdue ? `Overdue Task: ${t.title}` : `Task Due Today: ${t.title}`,
        overdue
          ? `This ${t.priority} priority task was due on ${t.due_date}.`
          : `Scheduled deadline today (${t.priority} priority).`,
        t.due_date
      );
    }
  }

  // 2. Upcoming events today
  if (prefs.event_reminders) {
    const eventsToday = db
      .prepare(
        `SELECT id, title, start_date, start_time, location FROM calendar_events
         WHERE user_id = ? AND start_date <= ? AND end_date >= ?`
      )
      .all(userId, today, today);

    for (const ev of eventsToday) {
      upsertNotification(
        userId,
        "event",
        `event-${ev.id}-${today}`,
        `Event Today: ${ev.title}`,
        `Starts at ${ev.start_time}${ev.location ? ` · ${ev.location}` : ""}`,
        `${today} ${ev.start_time}`
      );
    }
  }

  // 3. Habit reminders (unlogged habits past reminder_time or active today)
  if (prefs.habit_reminders) {
    const habits = db
      .prepare("SELECT id, title, reminder_time FROM habits WHERE user_id = ? AND archived = 0")
      .all(userId);
    const doneToday = new Set(
      db
        .prepare("SELECT habit_id FROM habit_logs WHERE user_id = ? AND log_date = ? AND completed = 1")
        .all(userId, today)
        .map((r) => r.habit_id)
    );

    for (const h of habits) {
      if (!doneToday.has(h.id) && (!h.reminder_time || nowHHMM >= h.reminder_time)) {
        upsertNotification(
          userId,
          "habit",
          `habit-${h.id}-${today}`,
          `Habit Reminder: ${h.title}`,
          `Don't break your streak — log "${h.title}" for today.`,
          `${today} ${h.reminder_time || "09:00"}`
        );
      }
    }
  }

  // 4. Goal deadlines (due within 3 days or overdue)
  if (prefs.goal_deadlines) {
    const goals = db
      .prepare(
        `SELECT id, title, target_date, progress FROM goals
         WHERE user_id = ? AND status != 'Completed' AND target_date != '' AND target_date <= ?`
      )
      .all(userId, soon);

    for (const g of goals) {
      const overdue = g.target_date < today;
      upsertNotification(
        userId,
        "goal",
        `goal-${g.id}-${today}`,
        overdue ? `Overdue Goal: ${g.title}` : `Goal Deadline Approaching: ${g.title}`,
        `Target date: ${g.target_date} · Current progress: ${g.progress}%`,
        g.target_date
      );
    }
  }

  // 5. Daily planning reminder if no plan or priorities set for today
  if (prefs.daily_planning) {
    const planCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM daily_priorities WHERE user_id = ? AND plan_date = ?")
      .get(userId, today).cnt;
    if (planCount === 0) {
      upsertNotification(
        userId,
        "daily",
        `daily-plan-${today}`,
        "Plan Your Day in My Day",
        "Pick your Top 3 priorities and time-block today for focused execution.",
        today
      );
    }
  }
};

const syncAllUsersNotifications = () => {
  try {
    const users = db.prepare("SELECT id FROM users").all();
    for (const u of users) {
      syncNotificationsForUser(u.id);
    }
  } catch (err) {
    console.error("Background notification sync error:", err.message);
  }
};

module.exports = {
  ensurePreferences,
  syncNotificationsForUser,
  syncAllUsersNotifications,
};
