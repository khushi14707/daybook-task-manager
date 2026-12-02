const db = require("../db");
const { getLocalDateStr } = require("../utils/helpers");
const { logActivity } = require("../utils/activity");

exports.getEntries = (req, res) => {
  try {
    const { q, mood, month } = req.query;
    let sql = "SELECT * FROM journal_entries WHERE user_id = ?";
    const params = [req.userId];

    if (mood && mood !== "All") {
      sql += " AND mood = ?";
      params.push(mood);
    }
    if (month) {
      sql += " AND entry_date LIKE ?";
      params.push(`${month}%`);
    }
    if (q?.trim()) {
      const like = `%${q.trim()}%`;
      sql += " AND (title LIKE ? OR content_html LIKE ? OR achievements LIKE ? OR learned LIKE ? OR gratitude LIKE ? OR reflection LIKE ?)";
      params.push(like, like, like, like, like, like);
    }

    sql += " ORDER BY entry_date DESC, updated_at DESC";
    const entries = db.prepare(sql).all(...params);
    res.json(entries);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEntryDates = (req, res) => {
  try {
    const rows = db
      .prepare("SELECT entry_date AS date, mood, COUNT(*) AS count FROM journal_entries WHERE user_id = ? GROUP BY entry_date")
      .all(req.userId);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createEntry = (req, res) => {
  try {
    const {
      entryDate,
      title,
      contentHtml,
      mood,
      achievements,
      learned,
      challenges,
      gratitude,
      reflection,
    } = req.body;

    const date = entryDate || getLocalDateStr();
    const result = db
      .prepare(
        `INSERT INTO journal_entries
          (user_id, entry_date, title, content_html, mood, achievements, learned, challenges, gratitude, reflection)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.userId,
        date,
        title?.trim() || `Daybook — ${date}`,
        contentHtml || "",
        mood || "Calm",
        achievements || "",
        learned || "",
        challenges || "",
        gratitude || "",
        reflection || ""
      );

    const created = db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(result.lastInsertRowid);
    logActivity(req.userId, null, "created", `Wrote journal entry "${created.title}"`);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateEntry = (req, res) => {
  try {
    const entry = db
      .prepare("SELECT * FROM journal_entries WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!entry) return res.status(404).json({ message: "Journal entry not found" });

    const {
      entryDate,
      title,
      contentHtml,
      mood,
      achievements,
      learned,
      challenges,
      gratitude,
      reflection,
    } = req.body;

    db.prepare(
      `UPDATE journal_entries
       SET entry_date = ?, title = ?, content_html = ?, mood = ?, achievements = ?,
           learned = ?, challenges = ?, gratitude = ?, reflection = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(
      entryDate ?? entry.entry_date,
      title !== undefined ? title.trim() || entry.title : entry.title,
      contentHtml ?? entry.content_html,
      mood ?? entry.mood,
      achievements ?? entry.achievements,
      learned ?? entry.learned,
      challenges ?? entry.challenges,
      gratitude ?? entry.gratitude,
      reflection ?? entry.reflection,
      entry.id
    );

    const updated = db.prepare("SELECT * FROM journal_entries WHERE id = ?").get(entry.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteEntry = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM journal_entries WHERE id = ? AND user_id = ?")
      .run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Journal entry not found" });
    res.json({ message: "Journal entry deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
