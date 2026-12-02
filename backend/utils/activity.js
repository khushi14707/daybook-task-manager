const db = require("../db");

exports.logActivity = (userId, taskId, action, details) => {
  try {
    db.prepare(
      "INSERT INTO activity_logs (user_id, task_id, action, details) VALUES (?, ?, ?, ?)"
    ).run(userId, taskId || null, action, details);
  } catch (err) {
    console.error("Failed to log activity:", err.message);
  }
};
