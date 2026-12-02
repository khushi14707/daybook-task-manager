const db = require("../db");
const { ensurePreferences, syncNotificationsForUser } = require("../utils/notificationService");

exports.getNotifications = (req, res) => {
  try {
    syncNotificationsForUser(req.userId);
    const items = db
      .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY is_read ASC, created_at DESC LIMIT 60")
      .all(req.userId);
    const unreadCount = items.filter((n) => n.is_read === 0).length;
    const preferences = ensurePreferences(req.userId);
    res.json({ notifications: items, unreadCount, preferences });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.markAsRead = (req, res) => {
  try {
    const result = db
      .prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Notification not found" });
    res.json({ message: "Marked as read" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.markAllRead = (req, res) => {
  try {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.userId);
    res.json({ message: "All notifications marked as read" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteNotification = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Notification not found" });
    res.json({ message: "Notification deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updatePreferences = (req, res) => {
  try {
    const prefs = ensurePreferences(req.userId);
    const {
      taskDeadlines,
      eventReminders,
      habitReminders,
      goalDeadlines,
      dailyPlanning,
      browserPush,
    } = req.body;

    db.prepare(
      `UPDATE notification_preferences
       SET task_deadlines = ?, event_reminders = ?, habit_reminders = ?,
           goal_deadlines = ?, daily_planning = ?, browser_push = ?, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`
    ).run(
      taskDeadlines !== undefined ? (taskDeadlines ? 1 : 0) : prefs.task_deadlines,
      eventReminders !== undefined ? (eventReminders ? 1 : 0) : prefs.event_reminders,
      habitReminders !== undefined ? (habitReminders ? 1 : 0) : prefs.habit_reminders,
      goalDeadlines !== undefined ? (goalDeadlines ? 1 : 0) : prefs.goal_deadlines,
      dailyPlanning !== undefined ? (dailyPlanning ? 1 : 0) : prefs.daily_planning,
      browserPush !== undefined ? (browserPush ? 1 : 0) : prefs.browser_push,
      req.userId
    );

    const updated = ensurePreferences(req.userId);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
