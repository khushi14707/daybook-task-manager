const db = require("../db");
const { getLocalDateStr, addDays } = require("../utils/helpers");

exports.getAnalyticsSummary = (req, res) => {
  try {
    const tasks = db
      .prepare(
        `SELECT id, title, priority, due_date AS dueDate, status, category,
                estimated_minutes AS estimatedMinutes, completed_at AS completedAt, created_at
         FROM tasks
         WHERE user_id = ? AND deleted = 0`
      )
      .all(req.userId);

    const focusSessions = db
      .prepare(
        `SELECT duration_minutes AS durationMinutes, mode, completed_at AS completedAt
         FROM focus_sessions
         WHERE user_id = ?`
      )
      .all(req.userId);

    const habits = db
      .prepare("SELECT id, title FROM habits WHERE user_id = ? AND archived = 0")
      .all(req.userId);
    const habitLogs = db
      .prepare("SELECT habit_id, log_date, completed FROM habit_logs WHERE user_id = ? AND log_date >= ?")
      .all(req.userId, addDays(getLocalDateStr(), -29));

    const goals = db
      .prepare("SELECT id, title, progress, status, target_date AS targetDate FROM goals WHERE user_id = ?")
      .all(req.userId);

    const journalsCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM journal_entries WHERE user_id = ?")
      .get(req.userId).cnt;

    const eventsCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM calendar_events WHERE user_id = ? AND end_date >= ?")
      .get(req.userId, getLocalDateStr()).cnt;

    const recentActivity = db
      .prepare(
        `SELECT id, task_id AS taskId, action, details, created_at AS createdAt
         FROM activity_logs
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 25`
      )
      .all(req.userId);

    const todayStr = getLocalDateStr();
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === "Completed").length;
    const inProgress = tasks.filter((t) => t.status === "In Progress").length;
    const pending = tasks.filter((t) => t.status === "Pending").length;
    const overdue = tasks.filter(
      (t) => t.dueDate && t.status !== "Completed" && t.dueDate < todayStr
    ).length;

    const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);

    const completedWithDue = tasks.filter((t) => t.status === "Completed" && t.dueDate);
    const onTimeCount = completedWithDue.filter((t) => {
      const doneDate = (t.completedAt || t.created_at || "").slice(0, 10);
      return doneDate <= t.dueDate;
    }).length;
    const onTimeRate =
      completedWithDue.length === 0
        ? 100
        : Math.round((onTimeCount / completedWithDue.length) * 100);

    const focusOnly = focusSessions.filter((s) => s.mode === "Focus");
    const totalFocusMinutes = focusOnly.reduce((sum, s) => sum + s.durationMinutes, 0);

    const habitPossible7 = habits.length * 7;
    const habitWindow7 = addDays(todayStr, -6);
    const habitDone7 = habitLogs.filter((l) => l.completed === 1 && l.log_date >= habitWindow7).length;
    const habitConsistency = habitPossible7 === 0 ? 0 : Math.round((habitDone7 / habitPossible7) * 100);

    const avgGoalProgress =
      goals.length === 0
        ? 0
        : Math.round(goals.reduce((s, g) => s + (g.progress || 0), 0) / goals.length);

    // 7-day trend combining Tasks, Focus Minutes & Habit Check-ins
    const weeklyTrend = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const dayKey = getLocalDateStr(dt);
      const label = dt.toLocaleDateString("en-US", { weekday: "short" });

      const dayCompleted = tasks.filter(
        (t) => t.status === "Completed" && (t.completedAt || "").slice(0, 10) === dayKey
      ).length;
      const dayCreated = tasks.filter(
        (t) => (t.created_at || "").slice(0, 10) === dayKey
      ).length;
      const dayFocus = focusOnly
        .filter((s) => (s.completedAt || "").slice(0, 10) === dayKey)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      const dayHabits = habitLogs.filter((l) => l.log_date === dayKey && l.completed === 1).length;

      weeklyTrend.push({
        date: dayKey,
        label,
        completed: dayCompleted,
        created: dayCreated,
        focusMinutes: dayFocus,
        habitsChecked: dayHabits,
      });
    }

    // Productivity streak (tasks completed OR focus OR habit logged)
    const activeDaySet = new Set([
      ...tasks.filter((t) => t.status === "Completed" && t.completedAt).map((t) => t.completedAt.slice(0, 10)),
      ...focusOnly.map((s) => (s.completedAt || "").slice(0, 10)),
      ...habitLogs.filter((l) => l.completed === 1).map((l) => l.log_date),
    ]);

    let streakDays = 0;
    const cursor = new Date();
    if (!activeDaySet.has(getLocalDateStr(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (activeDaySet.has(getLocalDateStr(cursor))) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const categories = ["General", "Work", "Study", "Personal", "Health"];
    const categoryBreakdown = categories.map((cat) => {
      const catTasks = tasks.filter((t) => (t.category || "General") === cat);
      return {
        category: cat,
        total: catTasks.length,
        completed: catTasks.filter((t) => t.status === "Completed").length,
        pending: catTasks.filter((t) => t.status !== "Completed").length,
      };
    });

    const priorityBreakdown = ["High", "Medium", "Low"].map((p) => {
      const pTasks = tasks.filter((t) => t.priority === p);
      return {
        priority: p,
        total: pTasks.length,
        completed: pTasks.filter((t) => t.status === "Completed").length,
      };
    });

    res.json({
      kpis: {
        total,
        completed,
        inProgress,
        pending,
        overdue,
        completionRate,
        onTimeRate,
        totalFocusMinutes,
        streakDays,
        habitConsistency,
        habitsCount: habits.length,
        goalsCount: goals.length,
        avgGoalProgress,
        journalsCount,
        upcomingEventsCount: eventsCount,
      },
      weeklyTrend,
      categoryBreakdown,
      priorityBreakdown,
      recentActivity,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
