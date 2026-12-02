const db = require("../db");

const getLocalDateStr = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const addDays = (dateStr, days) => {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(d.getTime())) return getLocalDateStr();
  d.setDate(d.getDate() + days);
  return getLocalDateStr(d);
};

const toMinutes = (hhmm) => {
  if (!hhmm || !hhmm.includes(":")) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

const timeRangesOverlap = (s1, e1, s2, e2) => {
  const a1 = toMinutes(s1);
  const b1 = toMinutes(e1);
  const a2 = toMinutes(s2);
  const b2 = toMinutes(e2);
  if (a1 === null || b1 === null || a2 === null || b2 === null) return false;
  return a1 < b2 && a2 < b1;
};

const recalculateGoalProgress = (goalId, userId) => {
  if (!goalId) return;
  const goal = db.prepare("SELECT * FROM goals WHERE id = ? AND user_id = ?").get(goalId, userId);
  if (!goal) return;

  const milestones = db
    .prepare("SELECT completed FROM goal_milestones WHERE goal_id = ? AND user_id = ?")
    .all(goalId, userId);
  const tasks = db
    .prepare("SELECT status FROM tasks WHERE goal_id = ? AND user_id = ? AND deleted = 0")
    .all(goalId, userId);

  const totalUnits = milestones.length + tasks.length;
  if (totalUnits === 0) return;

  const doneUnits =
    milestones.filter((m) => m.completed === 1).length +
    tasks.filter((t) => t.status === "Completed").length;
  const pct = Math.round((doneUnits / totalUnits) * 100);
  const nextStatus = pct === 100 ? "Completed" : goal.status === "Completed" ? "Active" : goal.status;
  const completedAt = nextStatus === "Completed" ? goal.completed_at || new Date().toISOString() : null;

  db.prepare("UPDATE goals SET progress = ?, status = ?, completed_at = ? WHERE id = ?").run(
    pct,
    nextStatus,
    completedAt,
    goalId
  );
};

module.exports = {
  getLocalDateStr,
  addDays,
  toMinutes,
  timeRangesOverlap,
  recalculateGoalProgress,
};
