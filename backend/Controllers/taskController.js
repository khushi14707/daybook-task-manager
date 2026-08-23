const db = require("../db");

const SELECT_FIELDS = `
  id, title, description, priority,
  due_date AS dueDate, status, category, user_id, created_at
`;

exports.getTasks = (req, res) => {
  try {
    const tasks = db
      .prepare(`SELECT ${SELECT_FIELDS} FROM tasks WHERE user_id = ? AND deleted = 0 ORDER BY created_at DESC`)
      .all(req.userId);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getTrash = (req, res) => {
  try {
    const tasks = db
      .prepare(`SELECT ${SELECT_FIELDS} FROM tasks WHERE user_id = ? AND deleted = 1 ORDER BY created_at DESC`)
      .all(req.userId);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createTask = (req, res) => {
  try {
    const { title, description, priority, dueDate, category } = req.body;

    if (!title?.trim()) return res.status(400).json({ message: "Title is required" });
    if (title.trim().length > 100) return res.status(400).json({ message: "Title too long (max 100 characters)" });
    if (priority && !["Low", "Medium", "High"].includes(priority)) {
      return res.status(400).json({ message: "Invalid priority value" });
    }

    const result = db
      .prepare("INSERT INTO tasks (title, description, priority, due_date, category, user_id) VALUES (?, ?, ?, ?, ?, ?)")
      .run(title.trim(), description || "", priority || "Medium", dueDate || "", category || "General", req.userId);

    const newTask = db.prepare(`SELECT ${SELECT_FIELDS} FROM tasks WHERE id = ?`).get(result.lastInsertRowid);
    res.status(201).json(newTask);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateTask = (req, res) => {
  try {
    const task = db.prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?").get(req.params.id, req.userId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const { title, description, priority, dueDate, status, category } = req.body;
    db.prepare(
      "UPDATE tasks SET title = ?, description = ?, priority = ?, due_date = ?, status = ?, category = ? WHERE id = ?"
    ).run(
      title ?? task.title,
      description ?? task.description,
      priority ?? task.priority,
      dueDate ?? task.due_date,
      status ?? task.status,
      category ?? task.category,
      task.id
    );

    const updated = db.prepare(`SELECT ${SELECT_FIELDS} FROM tasks WHERE id = ?`).get(task.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteTask = (req, res) => {
  try {
    const result = db
      .prepare("UPDATE tasks SET deleted = 1 WHERE id = ? AND user_id = ? AND deleted = 0")
      .run(req.params.id, req.userId);

    if (result.changes === 0) return res.status(404).json({ message: "Task not found" });
    res.json({ message: "Task moved to trash" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.restoreTask = (req, res) => {
  try {
    const result = db
      .prepare("UPDATE tasks SET deleted = 0 WHERE id = ? AND user_id = ? AND deleted = 1")
      .run(req.params.id, req.userId);

    if (result.changes === 0) return res.status(404).json({ message: "Task not found in trash" });

    const restored = db.prepare(`SELECT ${SELECT_FIELDS} FROM tasks WHERE id = ?`).get(req.params.id);
    res.json(restored);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.permanentDeleteTask = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM tasks WHERE id = ? AND user_id = ? AND deleted = 1")
      .run(req.params.id, req.userId);

    if (result.changes === 0) return res.status(404).json({ message: "Task not found in trash" });
    res.json({ message: "Task permanently deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};