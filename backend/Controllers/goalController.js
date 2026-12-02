const db = require("../db");
const { getLocalDateStr, recalculateGoalProgress } = require("../utils/helpers");
const { logActivity } = require("../utils/activity");

exports.getGoals = (req, res) => {
  try {
    const goals = db
      .prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY CASE status WHEN 'Active' THEN 1 ELSE 2 END, created_at DESC")
      .all(req.userId);

    const milestones = db
      .prepare("SELECT * FROM goal_milestones WHERE user_id = ? ORDER BY id ASC")
      .all(req.userId);

    const linkedTasks = db
      .prepare("SELECT id, title, status, priority, due_date AS dueDate, goal_id AS goalId FROM tasks WHERE user_id = ? AND deleted = 0 AND goal_id IS NOT NULL")
      .all(req.userId);

    const today = getLocalDateStr();
    const enriched = goals.map((g) => {
      const gMilestones = milestones.filter((m) => m.goal_id === g.id);
      const gTasks = linkedTasks.filter((t) => t.goalId === g.id);
      const isOverdue = Boolean(g.target_date && g.status !== "Completed" && g.target_date < today);
      return { ...g, isOverdue, milestones: gMilestones, linkedTasks: gTasks };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createGoal = (req, res) => {
  try {
    const { title, description, term, category, targetDate, milestones } = req.body;
    if (!title?.trim()) return res.status(400).json({ message: "Goal title is required" });

    const goalId = db.transaction(() => {
      const resGoal = db
        .prepare(
          "INSERT INTO goals (user_id, title, description, term, category, target_date) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .run(
          req.userId,
          title.trim(),
          description || "",
          term || "Short-Term",
          category || "Personal",
          targetDate || ""
        );
      const id = resGoal.lastInsertRowid;

      if (Array.isArray(milestones)) {
        const insM = db.prepare(
          "INSERT INTO goal_milestones (goal_id, user_id, title, due_date) VALUES (?, ?, ?, ?)"
        );
        for (const m of milestones) {
          const mTitle = typeof m === "string" ? m.trim() : m?.title?.trim();
          if (mTitle) insM.run(id, req.userId, mTitle, m?.dueDate || "");
        }
      }
      return id;
    })();

    const created = db.prepare("SELECT * FROM goals WHERE id = ?").get(goalId);
    const createdMilestones = db.prepare("SELECT * FROM goal_milestones WHERE goal_id = ?").all(goalId);
    logActivity(req.userId, null, "created", `Set new goal "${created.title}"`);
    res.status(201).json({ ...created, milestones: createdMilestones, linkedTasks: [] });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateGoal = (req, res) => {
  try {
    const goal = db.prepare("SELECT * FROM goals WHERE id = ? AND user_id = ?").get(req.params.id, req.userId);
    if (!goal) return res.status(404).json({ message: "Goal not found" });

    const { title, description, term, category, targetDate, progress, status } = req.body;
    const nextStatus = status ?? goal.status;
    let nextProgress = progress !== undefined ? Math.max(0, Math.min(100, Number(progress))) : goal.progress;
    let completedAt = goal.completed_at;
    if (nextStatus === "Completed") {
      nextProgress = 100;
      completedAt = completedAt || new Date().toISOString();
    } else if (status !== undefined && nextStatus !== "Completed") {
      completedAt = null;
    }

    db.prepare(
      `UPDATE goals
       SET title = ?, description = ?, term = ?, category = ?, target_date = ?, progress = ?, status = ?, completed_at = ?
       WHERE id = ?`
    ).run(
      title !== undefined ? title.trim() : goal.title,
      description ?? goal.description,
      term ?? goal.term,
      category ?? goal.category,
      targetDate ?? goal.target_date,
      nextProgress,
      nextStatus,
      completedAt,
      goal.id
    );

    const updated = db.prepare("SELECT * FROM goals WHERE id = ?").get(goal.id);
    if (status === "Completed" && goal.status !== "Completed") {
      logActivity(req.userId, null, "completed", `Achieved goal "${updated.title}"!`);
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteGoal = (req, res) => {
  try {
    const result = db.prepare("DELETE FROM goals WHERE id = ? AND user_id = ?").run(req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Goal not found" });
    res.json({ message: "Goal deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.addMilestone = (req, res) => {
  try {
    const goal = db.prepare("SELECT id FROM goals WHERE id = ? AND user_id = ?").get(req.params.id, req.userId);
    if (!goal) return res.status(404).json({ message: "Goal not found" });

    const { title, dueDate } = req.body;
    if (!title?.trim()) return res.status(400).json({ message: "Milestone title is required" });

    const result = db
      .prepare("INSERT INTO goal_milestones (goal_id, user_id, title, due_date) VALUES (?, ?, ?, ?)")
      .run(goal.id, req.userId, title.trim(), dueDate || "");

    recalculateGoalProgress(goal.id, req.userId);
    const created = db.prepare("SELECT * FROM goal_milestones WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.toggleMilestone = (req, res) => {
  try {
    const ms = db
      .prepare("SELECT * FROM goal_milestones WHERE id = ? AND goal_id = ? AND user_id = ?")
      .get(req.params.milestoneId, req.params.id, req.userId);
    if (!ms) return res.status(404).json({ message: "Milestone not found" });

    const next = ms.completed ? 0 : 1;
    db.prepare("UPDATE goal_milestones SET completed = ? WHERE id = ?").run(next, ms.id);
    recalculateGoalProgress(ms.goal_id, req.userId);
    const updated = db.prepare("SELECT * FROM goal_milestones WHERE id = ?").get(ms.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteMilestone = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM goal_milestones WHERE id = ? AND goal_id = ? AND user_id = ?")
      .run(req.params.milestoneId, req.params.id, req.userId);
    if (result.changes === 0) return res.status(404).json({ message: "Milestone not found" });
    recalculateGoalProgress(Number(req.params.id), req.userId);
    res.json({ message: "Milestone removed" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
