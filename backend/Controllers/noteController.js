const db = require("../db");
const { logActivity } = require("../utils/activity");

const attachTags = (notes) => {
  if (notes.length === 0) return [];
  const ids = notes.map((n) => n.id);
  const placeholders = ids.map(() => "?").join(",");
  const tagRows = db.prepare(`SELECT note_id, tag FROM note_tags WHERE note_id IN (${placeholders})`).all(...ids);
  const tagMap = new Map();
  for (const r of tagRows) {
    if (!tagMap.has(r.note_id)) tagMap.set(r.note_id, []);
    tagMap.get(r.note_id).push(r.tag);
  }
  return notes.map((n) => ({ ...n, tags: tagMap.get(n.id) || [] }));
};

const syncNoteTags = (noteId, tags) => {
  db.prepare("DELETE FROM note_tags WHERE note_id = ?").run(noteId);
  const list = Array.isArray(tags)
    ? tags
    : String(tags || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  const unique = [...new Set(list.map((t) => t.toLowerCase()))];
  const ins = db.prepare("INSERT INTO note_tags (note_id, tag) VALUES (?, ?)");
  for (const t of unique) ins.run(noteId, t);
};

exports.getNotes = (req, res) => {
  try {
    const { q, category, archived, tag } = req.query;
    let sql = `
      SELECT n.*, t.title AS taskTitle, g.title AS goalTitle
      FROM notes n
      LEFT JOIN tasks t ON t.id = n.task_id
      LEFT JOIN goals g ON g.id = n.goal_id
      WHERE n.user_id = ? AND n.archived = ?
    `;
    const params = [req.userId, archived === "1" ? 1 : 0];

    if (category && category !== "All") {
      sql += " AND n.category = ?";
      params.push(category);
    }
    if (q?.trim()) {
      const like = `%${q.trim()}%`;
      sql += " AND (n.title LIKE ? OR n.content_html LIKE ?)";
      params.push(like, like);
    }

    sql += " ORDER BY n.pinned DESC, n.updated_at DESC";
    let notes = attachTags(db.prepare(sql).all(...params));

    if (tag?.trim()) {
      const target = tag.trim().toLowerCase();
      notes = notes.filter((n) => n.tags.includes(target));
    }

    res.json(notes);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createNote = (req, res) => {
  try {
    const { title, contentHtml, category, pinned, taskId, goalId, tags } = req.body;
    if (!title?.trim()) return res.status(400).json({ message: "Note title is required" });

    let validTaskId = null;
    if (taskId) {
      const t = db.prepare("SELECT id FROM tasks WHERE id = ? AND user_id = ?").get(taskId, req.userId);
      if (!t) return res.status(404).json({ message: "Linked task not found" });
      validTaskId = t.id;
    }

    let validGoalId = null;
    if (goalId) {
      const g = db.prepare("SELECT id FROM goals WHERE id = ? AND user_id = ?").get(goalId, req.userId);
      if (!g) return res.status(404).json({ message: "Linked goal not found" });
      validGoalId = g.id;
    }

    const noteId = db.transaction(() => {
      const result = db
        .prepare(
          `INSERT INTO notes (user_id, title, content_html, category, pinned, task_id, goal_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.userId,
          title.trim(),
          contentHtml || "",
          category || "General",
          pinned ? 1 : 0,
          validTaskId,
          validGoalId
        );
      syncNoteTags(result.lastInsertRowid, tags);
      return result.lastInsertRowid;
    })();

    const created = attachTags(
      db
        .prepare(
          `SELECT n.*, t.title AS taskTitle, g.title AS goalTitle
           FROM notes n
           LEFT JOIN tasks t ON t.id = n.task_id
           LEFT JOIN goals g ON g.id = n.goal_id
           WHERE n.id = ?`
        )
        .all(noteId)
    )[0];

    logActivity(req.userId, validTaskId, "created", `Created note "${created.title}"`);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateNote = (req, res) => {
  try {
    const note = db.prepare("SELECT * FROM notes WHERE id = ? AND user_id = ?").get(req.params.id, req.userId);
    if (!note) return res.status(404).json({ message: "Note not found" });

    const { title, contentHtml, category, pinned, archived, taskId, goalId, tags } = req.body;

    let nextTaskId = note.task_id;
    if (taskId !== undefined) {
      if (!taskId) nextTaskId = null;
      else {
        const t = db.prepare("SELECT id FROM tasks WHERE id = ? AND user_id = ?").get(taskId, req.userId);
        if (!t) return res.status(404).json({ message: "Linked task not found" });
        nextTaskId = t.id;
      }
    }

    let nextGoalId = note.goal_id;
    if (goalId !== undefined) {
      if (!goalId) nextGoalId = null;
      else {
        const g = db.prepare("SELECT id FROM goals WHERE id = ? AND user_id = ?").get(goalId, req.userId);
        if (!g) return res.status(404).json({ message: "Linked goal not found" });
        nextGoalId = g.id;
      }
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE notes
         SET title = ?, content_html = ?, category = ?, pinned = ?, archived = ?,
             task_id = ?, goal_id = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).run(
        title !== undefined ? title.trim() || note.title : note.title,
        contentHtml ?? note.content_html,
        category ?? note.category,
        pinned !== undefined ? (pinned ? 1 : 0) : note.pinned,
        archived !== undefined ? (archived ? 1 : 0) : note.archived,
        nextTaskId,
        nextGoalId,
        note.id
      );
      if (tags !== undefined) syncNoteTags(note.id, tags);
    })();

    const updated = attachTags(
      db
        .prepare(
          `SELECT n.*, t.title AS taskTitle, g.title AS goalTitle
           FROM notes n
           LEFT JOIN tasks t ON t.id = n.task_id
           LEFT JOIN goals g ON g.id = n.goal_id
           WHERE n.id = ?`
        )
        .all(note.id)
    )[0];

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteNote = (req, res) => {
  try {
    const result = db.prepare("DELETE FROM notes WHERE id = ? AND user_id = ?").run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Note not found" });
    res.json({ message: "Note deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
