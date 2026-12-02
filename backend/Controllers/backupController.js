const db = require("../db");
const { logActivity } = require("../utils/activity");

const BACKUP_VERSION = "daybook-backup-v2";

const escapeCsv = (val) => {
  const str = String(val ?? "");
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

const stripUserId = (rows) =>
  rows.map(({ user_id, ...rest }) => rest);

exports.exportJournal = (req, res) => {
  try {
    const entries = db
      .prepare("SELECT * FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC")
      .all(req.userId);

    if (req.query.format === "csv") {
      const headers = ["ID", "Date", "Title", "Mood", "Achievements", "Learned", "Challenges", "Gratitude", "Reflection"];
      const rows = entries.map((e) =>
        [e.id, e.entry_date, e.title, e.mood, e.achievements, e.learned, e.challenges, e.gratitude, e.reflection]
          .map(escapeCsv)
          .join(",")
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="daybook-journal.csv"');
      return res.send([headers.join(","), ...rows].join("\n"));
    }

    res.setHeader("Content-Disposition", 'attachment; filename="daybook-journal.json"');
    res.json(stripUserId(entries));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.exportNotes = (req, res) => {
  try {
    const notes = db.prepare("SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC").all(req.userId);
    const noteIds = notes.map((n) => n.id);
    const tagMap = new Map();
    if (noteIds.length > 0) {
      const ph = noteIds.map(() => "?").join(",");
      for (const r of db.prepare(`SELECT note_id, tag FROM note_tags WHERE note_id IN (${ph})`).all(...noteIds)) {
        if (!tagMap.has(r.note_id)) tagMap.set(r.note_id, []);
        tagMap.get(r.note_id).push(r.tag);
      }
    }

    const enriched = stripUserId(notes).map((n) => ({ ...n, tags: tagMap.get(n.id) || [] }));

    if (req.query.format === "md") {
      const md = enriched
        .map(
          (n) =>
            `# ${n.title}\n- Category: ${n.category}\n- Tags: ${n.tags.join(", ") || "None"}\n\n${(n.content_html || "").replace(/<[^>]+>/g, "")}\n\n---\n`
        )
        .join("\n");
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="daybook-notes.md"');
      return res.send(md);
    }

    res.setHeader("Content-Disposition", 'attachment; filename="daybook-notes.json"');
    res.json(enriched);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.createFullBackup = (req, res) => {
  try {
    const user = db
      .prepare("SELECT name, username, email, occupation, bio, created_at FROM users WHERE id = ?")
      .get(req.userId);

    const goals = stripUserId(db.prepare("SELECT * FROM goals WHERE user_id = ?").all(req.userId));
    const goalMilestones = stripUserId(db.prepare("SELECT * FROM goal_milestones WHERE user_id = ?").all(req.userId));
    const tasks = stripUserId(db.prepare("SELECT * FROM tasks WHERE user_id = ?").all(req.userId));
    const taskIds = tasks.map((t) => t.id);
    const subtasks = taskIds.length
      ? db.prepare(`SELECT * FROM subtasks WHERE task_id IN (${taskIds.map(() => "?").join(",")})`).all(...taskIds)
      : [];
    const focusSessions = stripUserId(db.prepare("SELECT * FROM focus_sessions WHERE user_id = ?").all(req.userId));
    const dailyPlans = stripUserId(db.prepare("SELECT * FROM daily_plans WHERE user_id = ?").all(req.userId));
    const dailyPriorities = stripUserId(db.prepare("SELECT * FROM daily_priorities WHERE user_id = ?").all(req.userId));
    const journalEntries = stripUserId(db.prepare("SELECT * FROM journal_entries WHERE user_id = ?").all(req.userId));
    const habits = stripUserId(db.prepare("SELECT * FROM habits WHERE user_id = ?").all(req.userId));
    const habitLogs = stripUserId(db.prepare("SELECT * FROM habit_logs WHERE user_id = ?").all(req.userId));
    const notes = stripUserId(db.prepare("SELECT * FROM notes WHERE user_id = ?").all(req.userId));
    const noteIds = notes.map((n) => n.id);
    const noteTags = noteIds.length
      ? db.prepare(`SELECT * FROM note_tags WHERE note_id IN (${noteIds.map(() => "?").join(",")})`).all(...noteIds)
      : [];
    const events = stripUserId(db.prepare("SELECT * FROM calendar_events WHERE user_id = ?").all(req.userId));

    const totalRecords =
      goals.length +
      goalMilestones.length +
      tasks.length +
      subtasks.length +
      focusSessions.length +
      dailyPlans.length +
      dailyPriorities.length +
      journalEntries.length +
      habits.length +
      habitLogs.length +
      notes.length +
      events.length;

    db.prepare("INSERT INTO backup_history (user_id, backup_type, record_count, status) VALUES (?, ?, ?, ?)").run(
      req.userId,
      "Full JSON Export",
      totalRecords,
      "Completed"
    );

    const payload = {
      schemaVersion: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      account: user,
      recordCount: totalRecords,
      data: {
        goals,
        goalMilestones,
        tasks,
        subtasks,
        focusSessions,
        dailyPlans,
        dailyPriorities,
        journalEntries,
        habits,
        habitLogs,
        notes,
        noteTags,
        events,
      },
    };

    res.setHeader("Content-Disposition", 'attachment; filename="daybook-full-backup.json"');
    res.json(payload);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.restoreBackup = (req, res) => {
  try {
    const { backup, duplicateMode = "skip" } = req.body;
    if (!backup || backup.schemaVersion !== BACKUP_VERSION || typeof backup.data !== "object") {
      return res.status(400).json({
        message: `Invalid backup file. Expected schemaVersion "${BACKUP_VERSION}".`,
      });
    }

    const d = backup.data;
    let importedCount = 0;
    let skippedCount = 0;

    db.transaction(() => {
      const goalIdMap = new Map();
      const taskIdMap = new Map();
      const habitIdMap = new Map();
      const noteIdMap = new Map();

      // 1. Goals
      for (const g of Array.isArray(d.goals) ? d.goals : []) {
        if (!g?.title) continue;
        const existing = db
          .prepare("SELECT id FROM goals WHERE user_id = ? AND title = ?")
          .get(req.userId, g.title);
        if (existing) {
          goalIdMap.set(g.id, existing.id);
          if (duplicateMode === "overwrite") {
            db.prepare("UPDATE goals SET description = ?, term = ?, category = ?, target_date = ?, progress = ?, status = ? WHERE id = ?").run(
              g.description || "", g.term || "Short-Term", g.category || "Personal", g.target_date || "", g.progress || 0, g.status || "Active", existing.id
            );
            importedCount += 1;
          } else {
            skippedCount += 1;
          }
          continue;
        }
        const ins = db
          .prepare("INSERT INTO goals (user_id, title, description, term, category, target_date, progress, status, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(req.userId, g.title, g.description || "", g.term || "Short-Term", g.category || "Personal", g.target_date || "", g.progress || 0, g.status || "Active", g.completed_at || null);
        goalIdMap.set(g.id, ins.lastInsertRowid);
        importedCount += 1;
      }

      // 2. Goal Milestones
      for (const m of Array.isArray(d.goalMilestones) ? d.goalMilestones : []) {
        const mappedGoal = goalIdMap.get(m.goal_id);
        if (!mappedGoal || !m?.title) continue;
        const dup = db
          .prepare("SELECT id FROM goal_milestones WHERE goal_id = ? AND user_id = ? AND title = ?")
          .get(mappedGoal, req.userId, m.title);
        if (dup) {
          skippedCount += 1;
          continue;
        }
        db.prepare("INSERT INTO goal_milestones (goal_id, user_id, title, completed, due_date) VALUES (?, ?, ?, ?, ?)").run(
          mappedGoal, req.userId, m.title, m.completed ? 1 : 0, m.due_date || ""
        );
        importedCount += 1;
      }

      // 3. Tasks
      for (const t of Array.isArray(d.tasks) ? d.tasks : []) {
        if (!t?.title) continue;
        const existing = db
          .prepare("SELECT id FROM tasks WHERE user_id = ? AND title = ? AND due_date = ?")
          .get(req.userId, t.title, t.due_date || "");
        if (existing) {
          taskIdMap.set(t.id, existing.id);
          if (duplicateMode === "overwrite") {
            db.prepare("UPDATE tasks SET description = ?, priority = ?, status = ?, category = ?, tags = ?, estimated_minutes = ? WHERE id = ?").run(
              t.description || "", t.priority || "Medium", t.status || "Pending", t.category || "General", t.tags || "", t.estimated_minutes || 30, existing.id
            );
            importedCount += 1;
          } else {
            skippedCount += 1;
          }
          continue;
        }
        const ins = db
          .prepare(
            `INSERT INTO tasks (title, description, priority, due_date, status, category, tags, estimated_minutes, recurrence, completed_at, goal_id, scheduled_date, scheduled_start, scheduled_end, day_period, deleted, user_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            t.title,
            t.description || "",
            t.priority || "Medium",
            t.due_date || "",
            t.status || "Pending",
            t.category || "General",
            t.tags || "",
            t.estimated_minutes || 30,
            t.recurrence || "None",
            t.completed_at || null,
            goalIdMap.get(t.goal_id) || null,
            t.scheduled_date || "",
            t.scheduled_start || "",
            t.scheduled_end || "",
            t.day_period || "",
            t.deleted ? 1 : 0,
            req.userId
          );
        taskIdMap.set(t.id, ins.lastInsertRowid);
        importedCount += 1;
      }

      // 4. Subtasks
      for (const s of Array.isArray(d.subtasks) ? d.subtasks : []) {
        const mappedTask = taskIdMap.get(s.task_id);
        if (!mappedTask || !s?.title) continue;
        const dup = db.prepare("SELECT id FROM subtasks WHERE task_id = ? AND title = ?").get(mappedTask, s.title);
        if (dup) {
          skippedCount += 1;
          continue;
        }
        db.prepare("INSERT INTO subtasks (task_id, title, completed) VALUES (?, ?, ?)").run(
          mappedTask, s.title, s.completed ? 1 : 0
        );
        importedCount += 1;
      }

      // 5. Habits & Logs
      for (const h of Array.isArray(d.habits) ? d.habits : []) {
        if (!h?.title) continue;
        const existing = db.prepare("SELECT id FROM habits WHERE user_id = ? AND title = ?").get(req.userId, h.title);
        if (existing) {
          habitIdMap.set(h.id, existing.id);
          skippedCount += 1;
          continue;
        }
        const ins = db
          .prepare("INSERT INTO habits (user_id, title, description, frequency_type, target_days, weekly_target, reminder_time, color, archived) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(req.userId, h.title, h.description || "", h.frequency_type || "Daily", h.target_days || "Mon,Tue,Wed,Thu,Fri,Sat,Sun", h.weekly_target || 7, h.reminder_time || "09:00", h.color || "#6c5ce7", h.archived ? 1 : 0);
        habitIdMap.set(h.id, ins.lastInsertRowid);
        importedCount += 1;
      }

      for (const hl of Array.isArray(d.habitLogs) ? d.habitLogs : []) {
        const mappedHabit = habitIdMap.get(hl.habit_id);
        if (!mappedHabit || !hl?.log_date) continue;
        const resLog = db
          .prepare("INSERT OR IGNORE INTO habit_logs (habit_id, user_id, log_date, completed, note) VALUES (?, ?, ?, ?, ?)")
          .run(mappedHabit, req.userId, hl.log_date, hl.completed ? 1 : 0, hl.note || "");
        if (resLog.changes > 0) importedCount += 1;
        else skippedCount += 1;
      }

      // 6. Journal Entries
      for (const j of Array.isArray(d.journalEntries) ? d.journalEntries : []) {
        if (!j?.entry_date) continue;
        const dup = db
          .prepare("SELECT id FROM journal_entries WHERE user_id = ? AND entry_date = ? AND title = ?")
          .get(req.userId, j.entry_date, j.title || "");
        if (dup) {
          skippedCount += 1;
          continue;
        }
        db.prepare(
          "INSERT INTO journal_entries (user_id, entry_date, title, content_html, mood, achievements, learned, challenges, gratitude, reflection) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).run(req.userId, j.entry_date, j.title || "", j.content_html || "", j.mood || "Calm", j.achievements || "", j.learned || "", j.challenges || "", j.gratitude || "", j.reflection || "");
        importedCount += 1;
      }

      // 7. Notes & Tags
      for (const n of Array.isArray(d.notes) ? d.notes : []) {
        if (!n?.title) continue;
        const dup = db.prepare("SELECT id FROM notes WHERE user_id = ? AND title = ?").get(req.userId, n.title);
        if (dup) {
          noteIdMap.set(n.id, dup.id);
          skippedCount += 1;
          continue;
        }
        const ins = db
          .prepare("INSERT INTO notes (user_id, title, content_html, category, pinned, archived, task_id, goal_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .run(req.userId, n.title, n.content_html || "", n.category || "General", n.pinned ? 1 : 0, n.archived ? 1 : 0, taskIdMap.get(n.task_id) || null, goalIdMap.get(n.goal_id) || null);
        noteIdMap.set(n.id, ins.lastInsertRowid);
        importedCount += 1;
      }

      for (const nt of Array.isArray(d.noteTags) ? d.noteTags : []) {
        const mappedNote = noteIdMap.get(nt.note_id);
        if (!mappedNote || !nt?.tag) continue;
        const dup = db.prepare("SELECT id FROM note_tags WHERE note_id = ? AND tag = ?").get(mappedNote, nt.tag);
        if (!dup) db.prepare("INSERT INTO note_tags (note_id, tag) VALUES (?, ?)").run(mappedNote, nt.tag);
      }

      // 8. Events
      for (const ev of Array.isArray(d.events) ? d.events : []) {
        if (!ev?.title || !ev?.start_date) continue;
        const dup = db
          .prepare("SELECT id FROM calendar_events WHERE user_id = ? AND title = ? AND start_date = ? AND start_time = ?")
          .get(req.userId, ev.title, ev.start_date, ev.start_time || "09:00");
        if (dup) {
          skippedCount += 1;
          continue;
        }
        db.prepare(
          "INSERT INTO calendar_events (user_id, title, description, start_date, end_date, start_time, end_time, location, category, reminder_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).run(req.userId, ev.title, ev.description || "", ev.start_date, ev.end_date || ev.start_date, ev.start_time || "09:00", ev.end_time || "10:00", ev.location || "", ev.category || "Meeting", ev.reminder_minutes ?? 30);
        importedCount += 1;
      }

      // 9. Daily Plans & Priorities
      for (const dp of Array.isArray(d.dailyPlans) ? d.dailyPlans : []) {
        if (!dp?.plan_date) continue;
        db.prepare(
          `INSERT INTO daily_plans (user_id, plan_date, morning_note, afternoon_note, evening_note, reflection, summary)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, plan_date) DO NOTHING`
        ).run(req.userId, dp.plan_date, dp.morning_note || "", dp.afternoon_note || "", dp.evening_note || "", dp.reflection || "", dp.summary || "");
      }

      for (const pr of Array.isArray(d.dailyPriorities) ? d.dailyPriorities : []) {
        if (!pr?.title || !pr?.plan_date) continue;
        const dup = db.prepare("SELECT id FROM daily_priorities WHERE user_id = ? AND plan_date = ? AND title = ?").get(req.userId, pr.plan_date, pr.title);
        if (!dup) {
          db.prepare("INSERT INTO daily_priorities (user_id, plan_date, title, completed, task_id, position) VALUES (?, ?, ?, ?, ?, ?)").run(
            req.userId, pr.plan_date, pr.title, pr.completed ? 1 : 0, taskIdMap.get(pr.task_id) || null, pr.position || 0
          );
          importedCount += 1;
        }
      }

      db.prepare("INSERT INTO backup_history (user_id, backup_type, record_count, status) VALUES (?, ?, ?, ?)").run(
        req.userId,
        `Restore (${duplicateMode})`,
        importedCount,
        "Completed"
      );
    })();

    logActivity(req.userId, null, "restored", `Restored backup (${importedCount} imported, ${skippedCount} skipped)`);
    res.json({
      message: `Backup restored: ${importedCount} record(s) imported, ${skippedCount} duplicate(s) skipped.`,
      importedCount,
      skippedCount,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getBackupHistory = (req, res) => {
  try {
    const history = db
      .prepare("SELECT * FROM backup_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
      .all(req.userId);
    res.json(history);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
