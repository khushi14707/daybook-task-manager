const db = require("../db");
const { logActivity } = require("../utils/activity");
const { getLocalDateStr, recalculateGoalProgress } = require("../utils/helpers");

const VALID_PRIORITIES = ["Low", "Medium", "High"];
const VALID_STATUSES = ["Pending", "In Progress", "Completed"];
const VALID_RECURRENCES = ["None", "Daily", "Weekly", "Monthly"];

const BASE_QUERY = `
  SELECT
    t.id,
    t.title,
    t.description,
    t.priority,
    t.due_date AS dueDate,
    t.status,
    t.category,
    t.tags,
    t.estimated_minutes AS estimatedMinutes,
    t.recurrence,
    t.completed_at AS completedAt,
    t.position,
    t.goal_id AS goalId,
    g.title AS goalTitle,
    t.scheduled_date AS scheduledDate,
    t.scheduled_start AS scheduledStart,
    t.scheduled_end AS scheduledEnd,
    t.day_period AS dayPeriod,
    t.user_id,
    t.created_at,
    COALESCE(s.total, 0) AS subtaskCount,
    COALESCE(s.done, 0) AS completedSubtaskCount
  FROM tasks t
  LEFT JOIN goals g ON g.id = t.goal_id
  LEFT JOIN (
    SELECT
      task_id,
      COUNT(*) AS total,
      SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS done
    FROM subtasks
    GROUP BY task_id
  ) s ON s.task_id = t.id
`;

const getSingleTask = (id) => db.prepare(`${BASE_QUERY} WHERE t.id = ?`).get(id);

const shiftDateString = (dateStr, recurrence) => {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return "";
  if (recurrence === "Daily") base.setDate(base.getDate() + 1);
  else if (recurrence === "Weekly") base.setDate(base.getDate() + 7);
  else if (recurrence === "Monthly") base.setMonth(base.getMonth() + 1);
  return getLocalDateStr(base);
};

const localDateOffset = (daysOffset) => {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalDateStr(d);
};

exports.getTasks = (req, res) => {
  try {
    const tasks = db
      .prepare(`${BASE_QUERY} WHERE t.user_id = ? AND t.deleted = 0 ORDER BY t.position ASC, t.created_at DESC`)
      .all(req.userId);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getTrash = (req, res) => {
  try {
    const tasks = db
      .prepare(`${BASE_QUERY} WHERE t.user_id = ? AND t.deleted = 1 ORDER BY t.created_at DESC`)
      .all(req.userId);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createTask = (req, res) => {
  try {
    const {
      title,
      description,
      priority,
      dueDate,
      category,
      status,
      tags,
      estimatedMinutes,
      recurrence,
      goalId,
      scheduledDate,
      scheduledStart,
      scheduledEnd,
      dayPeriod,
    } = req.body;

    if (!title?.trim()) return res.status(400).json({ message: "Title is required" });
    if (title.trim().length > 100) {
      return res.status(400).json({ message: "Title too long (max 100 characters)" });
    }
    if (priority && !VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({ message: "Invalid priority value" });
    }
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }
    if (recurrence && !VALID_RECURRENCES.includes(recurrence)) {
      return res.status(400).json({ message: "Invalid recurrence value" });
    }

    let validGoalId = null;
    if (goalId) {
      const ownedGoal = db.prepare("SELECT id FROM goals WHERE id = ? AND user_id = ?").get(goalId, req.userId);
      if (!ownedGoal) return res.status(404).json({ message: "Linked goal not found" });
      validGoalId = ownedGoal.id;
    }

    const est = Number.isFinite(Number(estimatedMinutes))
      ? Math.max(5, Math.min(1440, Number(estimatedMinutes)))
      : 30;
    const finalStatus = status || "Pending";
    const completedAt = finalStatus === "Completed" ? new Date().toISOString() : null;

    const result = db
      .prepare(
        `INSERT INTO tasks
          (title, description, priority, due_date, status, category, tags, estimated_minutes, recurrence,
           completed_at, goal_id, scheduled_date, scheduled_start, scheduled_end, day_period, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title.trim(),
        description || "",
        priority || "Medium",
        dueDate || "",
        finalStatus,
        category || "General",
        typeof tags === "string" ? tags.trim() : Array.isArray(tags) ? tags.join(", ") : "",
        est,
        recurrence || "None",
        completedAt,
        validGoalId,
        scheduledDate || "",
        scheduledStart || "",
        scheduledEnd || "",
        dayPeriod || "",
        req.userId
      );

    if (validGoalId) recalculateGoalProgress(validGoalId, req.userId);

    const newTask = getSingleTask(result.lastInsertRowid);
    logActivity(req.userId, newTask.id, "created", `Created task "${newTask.title}"`);
    res.status(201).json(newTask);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateTask = (req, res) => {
  try {
    const task = db
      .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.userId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const {
      title,
      description,
      priority,
      dueDate,
      status,
      category,
      tags,
      estimatedMinutes,
      recurrence,
      position,
      goalId,
      scheduledDate,
      scheduledStart,
      scheduledEnd,
      dayPeriod,
    } = req.body;

    if (title !== undefined && !title.trim()) {
      return res.status(400).json({ message: "Title cannot be empty" });
    }
    if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({ message: "Invalid priority value" });
    }
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }
    if (recurrence !== undefined && !VALID_RECURRENCES.includes(recurrence)) {
      return res.status(400).json({ message: "Invalid recurrence value" });
    }

    let nextGoalId = task.goal_id;
    if (goalId !== undefined) {
      if (goalId === null || goalId === "") {
        nextGoalId = null;
      } else {
        const ownedGoal = db.prepare("SELECT id FROM goals WHERE id = ? AND user_id = ?").get(goalId, req.userId);
        if (!ownedGoal) return res.status(404).json({ message: "Linked goal not found" });
        nextGoalId = ownedGoal.id;
      }
    }

    const nextStatus = status ?? task.status;
    let nextCompletedAt = task.completed_at;
    if (nextStatus === "Completed" && task.status !== "Completed") {
      nextCompletedAt = new Date().toISOString();
    } else if (nextStatus !== "Completed") {
      nextCompletedAt = null;
    }

    const nextTags =
      tags === undefined
        ? task.tags
        : Array.isArray(tags)
        ? tags.join(", ")
        : String(tags).trim();

    const nextEst =
      estimatedMinutes === undefined
        ? task.estimated_minutes
        : Math.max(5, Math.min(1440, Number(estimatedMinutes) || 30));

    db.prepare(
      `UPDATE tasks
       SET title = ?, description = ?, priority = ?, due_date = ?, status = ?,
           category = ?, tags = ?, estimated_minutes = ?, recurrence = ?,
           completed_at = ?, position = ?, goal_id = ?,
           scheduled_date = ?, scheduled_start = ?, scheduled_end = ?, day_period = ?
       WHERE id = ?`
    ).run(
      title !== undefined ? title.trim() : task.title,
      description ?? task.description,
      priority ?? task.priority,
      dueDate ?? task.due_date,
      nextStatus,
      category ?? task.category,
      nextTags,
      nextEst,
      recurrence ?? task.recurrence,
      nextCompletedAt,
      position ?? task.position,
      nextGoalId,
      scheduledDate ?? task.scheduled_date,
      scheduledStart ?? task.scheduled_start,
      scheduledEnd ?? task.scheduled_end,
      dayPeriod ?? task.day_period,
      task.id
    );

    if (task.goal_id) recalculateGoalProgress(task.goal_id, req.userId);
    if (nextGoalId && nextGoalId !== task.goal_id) recalculateGoalProgress(nextGoalId, req.userId);

    const updated = getSingleTask(task.id);

    if (status !== undefined && status !== task.status) {
      logActivity(
        req.userId,
        task.id,
        nextStatus === "Completed" ? "completed" : "status_changed",
        `Moved "${updated.title}" to ${nextStatus}`
      );

      if (nextStatus === "Completed" && (updated.recurrence || "None") !== "None") {
        const nextDue = shiftDateString(updated.dueDate, updated.recurrence);
        const recResult = db
          .prepare(
            `INSERT INTO tasks
              (title, description, priority, due_date, status, category, tags, estimated_minutes, recurrence, goal_id, user_id)
             VALUES (?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?)`
          )
          .run(
            updated.title,
            updated.description,
            updated.priority,
            nextDue,
            updated.category,
            updated.tags,
            updated.estimatedMinutes,
            updated.recurrence,
            updated.goalId || null,
            req.userId
          );
        if (updated.goalId) recalculateGoalProgress(updated.goalId, req.userId);
        logActivity(
          req.userId,
          recResult.lastInsertRowid,
          "created",
          `Scheduled next ${updated.recurrence.toLowerCase()} occurrence of "${updated.title}"`
        );
      }
    } else {
      logActivity(req.userId, task.id, "updated", `Updated details for "${updated.title}"`);
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.bulkAction = (req, res) => {
  try {
    const { taskIds, action, value } = req.body;
    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return res.status(400).json({ message: "Select at least one task" });
    }

    const placeholders = taskIds.map(() => "?").join(",");

    const affectedGoals = db
      .prepare(`SELECT DISTINCT goal_id FROM tasks WHERE user_id = ? AND goal_id IS NOT NULL AND id IN (${placeholders})`)
      .all(req.userId, ...taskIds)
      .map((r) => r.goal_id);

    if (action === "status") {
      if (!VALID_STATUSES.includes(value)) {
        return res.status(400).json({ message: "Invalid status value" });
      }
      const completedAt = value === "Completed" ? new Date().toISOString() : null;
      db.prepare(
        `UPDATE tasks SET status = ?, completed_at = ? WHERE user_id = ? AND id IN (${placeholders})`
      ).run(value, completedAt, req.userId, ...taskIds);
      logActivity(req.userId, null, "status_changed", `Marked ${taskIds.length} task(s) as ${value}`);
    } else if (action === "priority") {
      if (!VALID_PRIORITIES.includes(value)) {
        return res.status(400).json({ message: "Invalid priority value" });
      }
      db.prepare(
        `UPDATE tasks SET priority = ? WHERE user_id = ? AND id IN (${placeholders})`
      ).run(value, req.userId, ...taskIds);
      logActivity(req.userId, null, "updated", `Changed priority to ${value} for ${taskIds.length} task(s)`);
    } else if (action === "delete") {
      db.prepare(
        `UPDATE tasks SET deleted = 1 WHERE user_id = ? AND id IN (${placeholders})`
      ).run(req.userId, ...taskIds);
      logActivity(req.userId, null, "deleted", `Moved ${taskIds.length} task(s) to trash`);
    } else {
      return res.status(400).json({ message: "Unsupported bulk action" });
    }

    for (const gId of affectedGoals) recalculateGoalProgress(gId, req.userId);

    res.json({ message: "Bulk action completed", count: taskIds.length });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteTask = (req, res) => {
  try {
    const existing = db
      .prepare("SELECT id, title, goal_id FROM tasks WHERE id = ? AND user_id = ? AND deleted = 0")
      .get(req.params.id, req.userId);
    if (!existing) return res.status(404).json({ message: "Task not found" });

    db.prepare("UPDATE tasks SET deleted = 1 WHERE id = ? AND user_id = ?").run(req.params.id, req.userId);
    if (existing.goal_id) recalculateGoalProgress(existing.goal_id, req.userId);
    logActivity(req.userId, existing.id, "deleted", `Moved "${existing.title}" to trash`);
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

    const restored = getSingleTask(req.params.id);
    if (restored.goalId) recalculateGoalProgress(restored.goalId, req.userId);
    logActivity(req.userId, restored.id, "restored", `Restored "${restored.title}" from trash`);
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

exports.emptyTrash = (req, res) => {
  try {
    const result = db
      .prepare("DELETE FROM tasks WHERE user_id = ? AND deleted = 1")
      .run(req.userId);
    res.json({ message: `Removed ${result.changes} task(s) permanently`, count: result.changes });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.exportTasks = (req, res) => {
  try {
    const tasks = db
      .prepare(`${BASE_QUERY} WHERE t.user_id = ? AND t.deleted = 0 ORDER BY t.created_at DESC`)
      .all(req.userId);

    if (req.query.format === "csv") {
      const escapeCsv = (val) => {
        const str = String(val ?? "");
        return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      };
      const headers = [
        "ID",
        "Title",
        "Description",
        "Status",
        "Priority",
        "Category",
        "Tags",
        "Goal",
        "DueDate",
        "ScheduledDate",
        "EstimatedMinutes",
        "Recurrence",
        "SubtasksCompleted",
        "SubtasksTotal",
        "CreatedAt",
      ];
      const rows = tasks.map((t) =>
        [
          t.id,
          t.title,
          t.description,
          t.status,
          t.priority,
          t.category,
          t.tags,
          t.goalTitle || "",
          t.dueDate,
          t.scheduledDate || "",
          t.estimatedMinutes,
          t.recurrence,
          t.completedSubtaskCount,
          t.subtaskCount,
          t.created_at,
        ]
          .map(escapeCsv)
          .join(",")
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="daybook-tasks.csv"');
      return res.send([headers.join(","), ...rows].join("\n"));
    }

    res.json(tasks);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.seedDemoData = (req, res) => {
  try {
    const today = localDateOffset(0);
    const yesterday = localDateOffset(-1);

    const tx = db.transaction(() => {
      // 1. Seed Goals
      const g1 = db
        .prepare(
          "INSERT INTO goals (user_id, title, description, term, category, target_date, progress, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .run(
          req.userId,
          "Ace Final Year Capstone & Placement Interviews",
          "Ship Daybook Pro, complete system design notes, and finish 30 DSA graph/DP problems.",
          "Short-Term",
          "Career",
          localDateOffset(21),
          40,
          "Active"
        ).lastInsertRowid;

      const g2 = db
        .prepare(
          "INSERT INTO goals (user_id, title, description, term, category, target_date, progress, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .run(
          req.userId,
          "Build 5AM Morning Routine & 5km Stamina",
          "Maintain daily cardio, reading, and hydration habits consistently for 30 days.",
          "Long-Term",
          "Health",
          localDateOffset(45),
          60,
          "Active"
        ).lastInsertRowid;

      db.prepare("INSERT INTO goal_milestones (goal_id, user_id, title, completed, due_date) VALUES (?, ?, ?, ?, ?)").run(
        g1, req.userId, "Complete Database & Backend APIs", 1, yesterday
      );
      db.prepare("INSERT INTO goal_milestones (goal_id, user_id, title, completed, due_date) VALUES (?, ?, ?, ?, ?)").run(
        g1, req.userId, "Prepare Architecture Presentation Deck", 0, localDateOffset(3)
      );
      db.prepare("INSERT INTO goal_milestones (goal_id, user_id, title, completed, due_date) VALUES (?, ?, ?, ?, ?)").run(
        g2, req.userId, "Complete 14-day running streak", 1, today
      );

      // 2. Seed Tasks linked to Goals + Scheduled in My Day
      const demoTasks = [
        {
          title: "Prepare Final Year Project Viva Deck",
          description: "Include architecture diagram, ER schema, API endpoints, and live workflow walkthrough.",
          priority: "High",
          dueDate: localDateOffset(1),
          scheduledDate: today,
          scheduledStart: "09:00",
          scheduledEnd: "10:30",
          dayPeriod: "Morning",
          status: "In Progress",
          category: "Study",
          tags: "presentation, viva, college",
          estimatedMinutes: 90,
          recurrence: "None",
          goalId: g1,
          subtasks: [
            ["Draft system architecture slide", 1],
            ["Export database ER diagram", 1],
            ["Rehearse live Pomodoro + Kanban demo", 0],
          ],
        },
        {
          title: "Implement JWT Refresh & Rate Limiting Audit",
          description: "Verify token expiration handling and security headers across all API routes.",
          priority: "High",
          dueDate: localDateOffset(2),
          scheduledDate: today,
          scheduledStart: "14:00",
          scheduledEnd: "15:00",
          dayPeriod: "Afternoon",
          status: "Pending",
          category: "Work",
          tags: "backend, security, express",
          estimatedMinutes: 60,
          recurrence: "None",
          goalId: g1,
          subtasks: [
            ["Audit auth middleware", 1],
            ["Verify rate limiter headers", 0],
          ],
        },
        {
          title: "DSA Practice: Graph Shortest Paths",
          description: "Solve Dijkstra and Bellman-Ford problems & revise time complexities.",
          priority: "Medium",
          dueDate: today,
          scheduledDate: today,
          scheduledStart: "18:00",
          scheduledEnd: "19:00",
          dayPeriod: "Evening",
          status: "In Progress",
          category: "Study",
          tags: "dsa, graphs, placement",
          estimatedMinutes: 45,
          recurrence: "Daily",
          goalId: g1,
          subtasks: [
            ["Network Delay Time", 1],
            ["Cheapest Flights Within K Stops", 0],
          ],
        },
        {
          title: "Submit Operating Systems Lab Record",
          description: "Print CPU scheduling and Banker's algorithm code listings.",
          priority: "High",
          dueDate: yesterday,
          status: "Pending",
          category: "Study",
          tags: "os, lab, urgent",
          estimatedMinutes: 40,
          recurrence: "None",
          subtasks: [],
        },
        {
          title: "Morning 5km Run & Mobility Stretch",
          description: "Maintain daily cardio streak and log hydration target.",
          priority: "Low",
          dueDate: today,
          status: "Completed",
          category: "Health",
          tags: "fitness, routine",
          estimatedMinutes: 35,
          recurrence: "Daily",
          goalId: g2,
          completedDaysAgo: 0,
          subtasks: [],
        },
        {
          title: "Design SQLite Indexing & WAL Benchmarks",
          description: "Compare query latency before and after composite index on tasks.",
          priority: "Medium",
          dueDate: localDateOffset(-2),
          status: "Completed",
          category: "Work",
          tags: "database, sqlite, perf",
          estimatedMinutes: 50,
          recurrence: "None",
          goalId: g1,
          completedDaysAgo: 1,
          subtasks: [
            ["Run EXPLAIN QUERY PLAN", 1],
            ["Document results in README", 1],
          ],
        },
      ];

      const insertTask = db.prepare(
        `INSERT INTO tasks
          (title, description, priority, due_date, status, category, tags, estimated_minutes, recurrence,
           completed_at, goal_id, scheduled_date, scheduled_start, scheduled_end, day_period, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertSub = db.prepare("INSERT INTO subtasks (task_id, title, completed) VALUES (?, ?, ?)");
      const insertFocus = db.prepare(
        "INSERT INTO focus_sessions (user_id, task_id, duration_minutes, mode, completed_at) VALUES (?, ?, ?, 'Focus', ?)"
      );

      const createdIds = [];
      for (const item of demoTasks) {
        let completedAt = null;
        if (item.status === "Completed") {
          const dt = new Date();
          dt.setDate(dt.getDate() - (item.completedDaysAgo ?? 0));
          completedAt = dt.toISOString();
        }
        const info = insertTask.run(
          item.title,
          item.description,
          item.priority,
          item.dueDate,
          item.status,
          item.category,
          item.tags,
          item.estimatedMinutes,
          item.recurrence,
          completedAt,
          item.goalId || null,
          item.scheduledDate || "",
          item.scheduledStart || "",
          item.scheduledEnd || "",
          item.dayPeriod || "",
          req.userId
        );
        const taskId = info.lastInsertRowid;
        createdIds.push(taskId);
        for (const [subTitle, done] of item.subtasks) {
          insertSub.run(taskId, subTitle, done);
        }
        if (item.scheduledDate && item.scheduledStart) {
          db.prepare(
            "INSERT INTO scheduled_items (user_id, task_id, schedule_date, start_time, end_time, period, block_title) VALUES (?, ?, ?, ?, ?, ?, ?)"
          ).run(req.userId, taskId, item.scheduledDate, item.scheduledStart, item.scheduledEnd, item.dayPeriod, item.title);
        }
      }

      // 3. Seed My Day plan & Top 3 priorities
      db.prepare(
        `INSERT INTO daily_plans (user_id, plan_date, morning_note, afternoon_note, evening_note, reflection)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, plan_date) DO UPDATE SET morning_note=excluded.morning_note`
      ).run(
        req.userId,
        today,
        "Deep focus on Viva slides before noon.",
        "Code review & security testing.",
        "Solve 2 graph problems & wind down.",
        "Staying focused on one high-impact deliverable at a time."
      );

      db.prepare("INSERT INTO daily_priorities (user_id, plan_date, title, completed, task_id, position) VALUES (?, ?, ?, ?, ?, ?)").run(
        req.userId, today, "Finish Viva Presentation Deck", 0, createdIds[0], 0
      );
      db.prepare("INSERT INTO daily_priorities (user_id, plan_date, title, completed, task_id, position) VALUES (?, ?, ?, ?, ?, ?)").run(
        req.userId, today, "Complete Security Audit", 0, createdIds[1], 1
      );
      db.prepare("INSERT INTO daily_priorities (user_id, plan_date, title, completed, task_id, position) VALUES (?, ?, ?, ?, ?, ?)").run(
        req.userId, today, "Morning 5km Cardio", 1, createdIds[4], 2
      );

      // 4. Seed Habits + Habit Logs
      const h1 = db
        .prepare("INSERT INTO habits (user_id, title, description, frequency_type, weekly_target, reminder_time, color) VALUES (?, ?, ?, 'Daily', 7, '07:00', '#22c55e')")
        .run(req.userId, "Morning Hydration & 20m Walk", "Start the day away from screens",).lastInsertRowid;
      const h2 = db
        .prepare("INSERT INTO habits (user_id, title, description, frequency_type, weekly_target, reminder_time, color) VALUES (?, ?, ?, 'Daily', 6, '20:00', '#6c5ce7')")
        .run(req.userId, "1 Hour Focused Coding / DSA", "Zero distractions deep practice").lastInsertRowid;

      for (let i = 0; i < 6; i++) {
        const dStr = localDateOffset(-i);
        db.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, user_id, log_date, completed) VALUES (?, ?, ?, 1)").run(h1, req.userId, dStr);
        if (i !== 2) {
          db.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, user_id, log_date, completed) VALUES (?, ?, ?, 1)").run(h2, req.userId, dStr);
        }
      }

      // 5. Seed Journal Entries
      db.prepare(
        `INSERT INTO journal_entries (user_id, entry_date, title, content_html, mood, achievements, learned, challenges, gratitude, reflection)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        req.userId,
        today,
        "Productive Architecture Sprint",
        "<p>Integrated <b>Daybook</b> modules into a unified workspace with SQLite transactions and clean API boundaries.</p>",
        "Motivated",
        "Finished database schema design and connected Kanban + My Day.",
        "Using composite indexes in SQLite dramatically simplifies multi-module queries.",
        "Balancing college coursework deadlines with project polish.",
        "Grateful for supportive peers and steady progress.",
        "Tomorrow: rehearse the live product demo end-to-end."
      );

      // 6. Seed Notes
      const n1 = db
        .prepare("INSERT INTO notes (user_id, title, content_html, category, pinned, task_id, goal_id) VALUES (?, ?, ?, ?, 1, ?, ?)")
        .run(
          req.userId,
          "Viva Presentation Talking Points",
          "<ul><li>Highlight SQLite WAL + Foreign Keys</li><li>Demo Smart Quick-Add & AI Assistant</li><li>Show Backup & Restore integrity checks</li></ul>",
          "Study",
          createdIds[0],
          g1
        ).lastInsertRowid;
      db.prepare("INSERT INTO note_tags (note_id, tag) VALUES (?, ?)").run(n1, "viva");
      db.prepare("INSERT INTO note_tags (note_id, tag) VALUES (?, ?)").run(n1, "architecture");

      // 7. Seed Events
      db.prepare(
        "INSERT INTO calendar_events (user_id, title, description, start_date, end_date, start_time, end_time, location, category, reminder_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(
        req.userId,
        "Project Guide Review Meeting",
        "Present Daybook architecture and database schema to faculty mentor.",
        today,
        today,
        "11:30",
        "12:15",
        "CS Seminar Hall 2",
        "Academic",
        30
      );

      // 8. Focus Sessions
      [
        [0, 25],
        [0, 25],
        [1, 50],
        [2, 25],
        [4, 45],
      ].forEach(([daysAgo, mins], idx) => {
        const dt = new Date();
        dt.setDate(dt.getDate() - daysAgo);
        insertFocus.run(req.userId, createdIds[idx % createdIds.length], mins, dt.toISOString());
      });

      recalculateGoalProgress(g1, req.userId);
      recalculateGoalProgress(g2, req.userId);
    });

    tx();
    logActivity(req.userId, null, "seeded", "Populated complete Daybook demo workspace across all modules");
    res.status(201).json({ message: "Complete Daybook demo workspace populated!" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
