const db = require("../db");
const { logActivity } = require("../utils/activity");

exports.getFocusSessions = (req, res) => {
  try {
    const sessions = db
      .prepare(
        `SELECT
           f.id,
           f.task_id AS taskId,
           t.title AS taskTitle,
           f.duration_minutes AS durationMinutes,
           f.mode,
           f.completed_at AS completedAt
         FROM focus_sessions f
         LEFT JOIN tasks t ON t.id = f.task_id
         WHERE f.user_id = ?
         ORDER BY f.completed_at DESC
         LIMIT 30`
      )
      .all(req.userId);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMinutes = sessions
      .filter((s) => s.mode === "Focus" && (s.completedAt || "").slice(0, 10) === todayStr)
      .reduce((acc, s) => acc + s.durationMinutes, 0);

    const totalMinutes = db
      .prepare(
        "SELECT COALESCE(SUM(duration_minutes), 0) AS total FROM focus_sessions WHERE user_id = ? AND mode = 'Focus'"
      )
      .get(req.userId).total;

    res.json({ sessions, todayMinutes, totalMinutes });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createFocusSession = (req, res) => {
  try {
    const { taskId, durationMinutes, mode } = req.body;
    const mins = Number(durationMinutes);
    if (!Number.isFinite(mins) || mins < 1 || mins > 240) {
      return res.status(400).json({ message: "Duration must be between 1 and 240 minutes" });
    }

    const sessionMode = ["Focus", "Short Break", "Long Break"].includes(mode) ? mode : "Focus";

    let linkedTask = null;
    if (taskId) {
      linkedTask = db
        .prepare("SELECT id, title FROM tasks WHERE id = ? AND user_id = ?")
        .get(taskId, req.userId);
      if (!linkedTask) return res.status(404).json({ message: "Linked task not found" });
    }

    const result = db
      .prepare(
        "INSERT INTO focus_sessions (user_id, task_id, duration_minutes, mode) VALUES (?, ?, ?, ?)"
      )
      .run(req.userId, linkedTask ? linkedTask.id : null, Math.round(mins), sessionMode);

    const created = db
      .prepare(
        `SELECT
           f.id,
           f.task_id AS taskId,
           t.title AS taskTitle,
           f.duration_minutes AS durationMinutes,
           f.mode,
           f.completed_at AS completedAt
         FROM focus_sessions f
         LEFT JOIN tasks t ON t.id = f.task_id
         WHERE f.id = ?`
      )
      .get(result.lastInsertRowid);

    if (sessionMode === "Focus") {
      const detail = linkedTask
        ? `Completed ${Math.round(mins)}m focus session on "${linkedTask.title}"`
        : `Completed ${Math.round(mins)}m deep focus session`;
      logActivity(req.userId, linkedTask?.id || null, "focus_completed", detail);
    }

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
