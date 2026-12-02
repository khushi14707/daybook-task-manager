const db = require("../db");
const { logActivity } = require("../utils/activity");

const findOwnedTask = (taskId, userId) =>
  db.prepare("SELECT id, title FROM tasks WHERE id = ? AND user_id = ?").get(taskId, userId);

// GET /api/tasks/:taskId/subtasks
exports.getSubtasks = (req, res) => {
  try {
    const task = findOwnedTask(req.params.taskId, req.userId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const subtasks = db
      .prepare("SELECT * FROM subtasks WHERE task_id = ? ORDER BY created_at ASC")
      .all(req.params.taskId);

    res.json(subtasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/tasks/:taskId/subtasks
exports.createSubtask = (req, res) => {
  try {
    const task = findOwnedTask(req.params.taskId, req.userId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const { title } = req.body;
    if (!title?.trim()) {
      return res.status(400).json({ message: "Subtask title is required" });
    }

    const result = db
      .prepare("INSERT INTO subtasks (task_id, title) VALUES (?, ?)")
      .run(req.params.taskId, title.trim());

    const newSubtask = db.prepare("SELECT * FROM subtasks WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.userId, task.id, "subtask_added", `Added subtask "${newSubtask.title}" to "${task.title}"`);
    res.status(201).json(newSubtask);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/tasks/:taskId/subtasks/:subtaskId
exports.toggleSubtask = (req, res) => {
  try {
    const task = findOwnedTask(req.params.taskId, req.userId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const subtask = db
      .prepare("SELECT * FROM subtasks WHERE id = ? AND task_id = ?")
      .get(req.params.subtaskId, req.params.taskId);

    if (!subtask) return res.status(404).json({ message: "Subtask not found" });

    const { completed } = req.body;
    db.prepare("UPDATE subtasks SET completed = ? WHERE id = ?").run(
      completed ? 1 : 0,
      subtask.id
    );

    const updated = db.prepare("SELECT * FROM subtasks WHERE id = ?").get(subtask.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// DELETE /api/tasks/:taskId/subtasks/:subtaskId
exports.deleteSubtask = (req, res) => {
  try {
    const task = findOwnedTask(req.params.taskId, req.userId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const result = db
      .prepare("DELETE FROM subtasks WHERE id = ? AND task_id = ?")
      .run(req.params.subtaskId, req.params.taskId);

    if (result.changes === 0) return res.status(404).json({ message: "Subtask not found" });
    res.json({ message: "Subtask deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
