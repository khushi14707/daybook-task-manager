const db = require("../db");
const { getLocalDateStr, addDays, timeRangesOverlap } = require("../utils/helpers");
const { logActivity } = require("../utils/activity");

const getUserContext = (userId) => {
  const today = getLocalDateStr();
  const tasks = db
    .prepare(
      `SELECT id, title, description, priority, status, category, due_date AS dueDate,
              estimated_minutes AS estimatedMinutes, scheduled_date AS scheduledDate
       FROM tasks WHERE user_id = ? AND deleted = 0 ORDER BY created_at DESC`
    )
    .all(userId);

  const habits = db
    .prepare("SELECT id, title, frequency_type AS frequencyType, reminder_time AS reminderTime FROM habits WHERE user_id = ? AND archived = 0")
    .all(userId);
  const habitLogsToday = new Set(
    db.prepare("SELECT habit_id FROM habit_logs WHERE user_id = ? AND log_date = ? AND completed = 1").all(userId, today).map((r) => r.habit_id)
  );

  const goals = db
    .prepare("SELECT id, title, term, category, target_date AS targetDate, progress, status FROM goals WHERE user_id = ?")
    .all(userId);

  const journals = db
    .prepare("SELECT entry_date AS entryDate, title, mood, achievements, learned, challenges, reflection FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC LIMIT 7")
    .all(userId);

  const events = db
    .prepare("SELECT id, title, start_date AS startDate, end_date AS endDate, start_time AS startTime, end_time AS endTime, location FROM calendar_events WHERE user_id = ? AND end_date >= ? ORDER BY start_date ASC, start_time ASC LIMIT 10")
    .all(userId, today);

  const overdueTasks = tasks.filter((t) => t.status !== "Completed" && t.dueDate && t.dueDate < today);
  const pendingTasks = tasks.filter((t) => t.status !== "Completed");

  return {
    today,
    tasks,
    pendingTasks,
    overdueTasks,
    habits: habits.map((h) => ({ ...h, doneToday: habitLogsToday.has(h.id) })),
    goals,
    journals,
    events,
  };
};

const parseNaturalTasksFallback = (prompt) => {
  const cleaned = prompt
    .replace(/^(create|add|make|plan|schedule|turn into)\s+(tasks?|to-?do|items?)\s*(for|:)?\s*/i, "")
    .trim();

  const segments = cleaned
    .split(/(?:,|;|\band\b|\n)+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  const today = getLocalDateStr();
  const tomorrow = addDays(today, 1);

  return segments.slice(0, 6).map((seg) => {
    let priority = "Medium";
    if (/\b(high|urgent|important|critical|asap)\b/i.test(seg)) priority = "High";
    else if (/\b(low|optional|minor)\b/i.test(seg)) priority = "Low";

    let category = "General";
    if (/\b(study|exam|viva|assignment|lecture|dsa|notes|read)\b/i.test(seg)) category = "Study";
    else if (/\b(work|deploy|code|api|meeting|project|report|client)\b/i.test(seg)) category = "Work";
    else if (/\b(run|gym|workout|sleep|health|walk|yoga|water)\b/i.test(seg)) category = "Health";
    else if (/\b(buy|clean|family|personal|call|home)\b/i.test(seg)) category = "Personal";

    let dueDate = /\btomorrow\b/i.test(prompt) ? tomorrow : today;
    if (/\bnext week\b/i.test(seg)) dueDate = addDays(today, 7);

    let estimatedMinutes = 30;
    const minMatch = seg.match(/(\d+)\s*(m|min|mins|minutes)\b/i);
    const hrMatch = seg.match(/(\d+)\s*(h|hr|hrs|hour|hours)\b/i);
    if (minMatch) estimatedMinutes = Math.min(240, Math.max(10, Number(minMatch[1])));
    else if (hrMatch) estimatedMinutes = Math.min(240, Math.max(15, Number(hrMatch[1]) * 60));

    const cleanTitle = seg
      .replace(/\((.*?)\)/g, "")
      .replace(/\b(high|medium|low|urgent|today|tomorrow|next week)\b/gi, "")
      .replace(/\b\d+\s*(m|min|mins|minutes|h|hr|hrs|hour|hours)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);

    return {
      title: cleanTitle || seg.slice(0, 80),
      priority,
      category,
      dueDate,
      estimatedMinutes,
    };
  });
};

const buildRealisticSchedule = (ctx, targetDate) => {
  const date = targetDate || ctx.today;
  const dayEvents = ctx.events.filter((e) => e.startDate <= date && e.endDate >= date);
  const candidates = [...ctx.pendingTasks]
    .sort((a, b) => {
      const rank = { High: 1, Medium: 2, Low: 3 };
      const aOver = a.dueDate && a.dueDate < date ? -1 : 0;
      const bOver = b.dueDate && b.dueDate < date ? -1 : 0;
      if (aOver !== bOver) return aOver - bOver;
      return (rank[a.priority] || 3) - (rank[b.priority] || 3);
    })
    .slice(0, 5);

  const slots = [];
  let cursorMinutes = 9 * 60; // Start 09:00
  const fmt = (mins) =>
    `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

  for (const task of candidates) {
    const dur = Math.min(90, Math.max(30, task.estimatedMinutes || 45));
    let placed = false;
    while (cursorMinutes + dur <= 21 * 60) {
      const s = fmt(cursorMinutes);
      const e = fmt(cursorMinutes + dur);
      const hasEventConflict = dayEvents.some((ev) => timeRangesOverlap(s, e, ev.startTime, ev.endTime));
      if (!hasEventConflict) {
        slots.push({
          taskId: task.id,
          title: task.title,
          priority: task.priority,
          startTime: s,
          endTime: e,
          period: cursorMinutes < 12 * 60 ? "Morning" : cursorMinutes < 17 * 60 ? "Afternoon" : "Evening",
          date,
        });
        cursorMinutes += dur + 15; // 15m buffer
        placed = true;
        break;
      }
      cursorMinutes += 30;
    }
    if (!placed) break;
  }

  return slots;
};

const callExternalLLM = async (systemPrompt, userPrompt) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nUser request:\n${userPrompt}` }] }],
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { provider: "gemini", text };
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.4,
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      const text = data?.choices?.[0]?.message?.content;
      if (text) return { provider: "openai", text };
    }
  }

  return null;
};

const buildRuleBasedResponse = (mode, prompt, ctx) => {
  const pLower = (prompt || "").toLowerCase();
  let reply = "";
  let suggestedTasks = [];
  let suggestedSchedule = [];

  if (
    mode === "create-tasks" ||
    /^(create|add|make|plan|convert|turn)\b/i.test(pLower) ||
    pLower.includes("into tasks")
  ) {
    suggestedTasks = parseNaturalTasksFallback(prompt || "Review daily priorities");
    reply =
      suggestedTasks.length > 0
        ? `I parsed ${suggestedTasks.length} structured task(s) from your message. Review the suggested tasks below and click "Confirm & Create" to save them to your workspace.`
        : "Please describe the tasks you want to create (e.g., 'Finish OS Lab high priority 45m, Revise DBMS tomorrow').";
  } else if (mode === "suggest-priorities" || pLower.includes("priorit")) {
    const ranked = [...ctx.pendingTasks]
      .sort((a, b) => {
        const score = (t) =>
          (t.dueDate && t.dueDate <= ctx.today ? 0 : 10) +
          ({ High: 1, Medium: 2, Low: 3 }[t.priority] || 3);
        return score(a) - score(b);
      })
      .slice(0, 3);
    reply =
      ranked.length === 0
        ? "You have no pending tasks right now. Consider reviewing your active goals or setting new milestones."
        : `Based on urgency and deadlines, here are your Top ${ranked.length} recommended priorities for today (${ctx.today}):\n` +
          ranked.map((t, i) => `${i + 1}. [${t.priority}] ${t.title}${t.dueDate ? ` (Due: ${t.dueDate})` : ""}`).join("\n");
  } else if (mode === "generate-schedule" || pLower.includes("schedule") || pLower.includes("time block")) {
    suggestedSchedule = buildRealisticSchedule(ctx, ctx.today);
    reply =
      suggestedSchedule.length > 0
        ? `I generated a realistic schedule for ${ctx.today} around your ${ctx.events.filter((e) => e.startDate === ctx.today).length} scheduled event(s). Review the proposed time blocks below and confirm to apply them to My Day.`
        : "No pending tasks available to schedule for today.";
  } else if (mode === "summarize-journal" || pLower.includes("journal") || pLower.includes("mood")) {
    if (ctx.journals.length === 0) {
      reply = "No journal entries found yet. Write your first entry in Daybook / Journal to get AI summaries and mood insights.";
    } else {
      const moods = ctx.journals.map((j) => j.mood).join(", ");
      const wins = ctx.journals.filter((j) => j.achievements).map((j) => `• ${j.entryDate}: ${j.achievements}`).slice(0, 3);
      const lessons = ctx.journals.filter((j) => j.learned).map((j) => `• ${j.learned}`).slice(0, 3);
      reply =
        `Journal Summary (Last ${ctx.journals.length} entries):\n` +
        `• Recorded Moods: ${moods}\n` +
        (wins.length ? `\nKey Achievements:\n${wins.join("\n")}\n` : "") +
        (lessons.length ? `\nKey Learnings:\n${lessons.join("\n")}` : "");
    }
  } else if (mode === "overdue" || pLower.includes("overdue")) {
    reply =
      ctx.overdueTasks.length === 0
        ? "Great news! You have 0 overdue tasks right now."
        : `You have ${ctx.overdueTasks.length} overdue task(s):\n` +
          ctx.overdueTasks.map((t) => `• [${t.priority}] ${t.title} (Was due ${t.dueDate})`).join("\n") +
          "\n\nSuggestion: Carry the critical ones forward in My Day or break them into smaller 25-minute Focus blocks.";
  } else if (mode === "analyze-patterns" || pLower.includes("pattern") || pLower.includes("improve") || pLower.includes("analy")) {
    const completed = ctx.tasks.filter((t) => t.status === "Completed").length;
    const total = ctx.tasks.length;
    const rate = total ? Math.round((completed / total) * 100) : 0;
    const habitsDone = ctx.habits.filter((h) => h.doneToday).length;
    const activeGoals = ctx.goals.filter((g) => g.status !== "Completed");
    reply =
      `Productivity Analysis (Live Data):\n` +
      `• Task Completion: ${completed}/${total} (${rate}%)\n` +
      `• Overdue Tasks: ${ctx.overdueTasks.length}\n` +
      `• Habits Checked Today: ${habitsDone}/${ctx.habits.length}\n` +
      `• Active Goals: ${activeGoals.length}\n\n` +
      `AI Improvement Suggestions:\n` +
      (ctx.overdueTasks.length > 0
        ? `1. Clear or reschedule your ${ctx.overdueTasks.length} overdue task(s) first using My Day Carry-Forward.\n`
        : `1. Deadlines are healthy — keep using 25m Focus blocks on High priority work.\n`) +
      (ctx.habits.length > habitsDone
        ? `2. Complete remaining ${ctx.habits.length - habitsDone} habit(s) today to protect your consistency streak.\n`
        : `2. All daily habits are complete — great consistency!\n`) +
      `3. Link remaining ungrouped tasks to your active goals so goal progress updates automatically.`;
  } else {
    // General Q&A grounded in actual user data
    const activeGoals = ctx.goals.filter((g) => g.status !== "Completed");
    reply =
      `Here is a live snapshot of your Daybook data for ${ctx.today}:\n` +
      `• Active Tasks: ${ctx.pendingTasks.length} (${ctx.overdueTasks.length} overdue)\n` +
      `• Habits Today: ${ctx.habits.filter((h) => h.doneToday).length}/${ctx.habits.length} completed\n` +
      `• Active Goals: ${activeGoals.length}\n` +
      `• Upcoming Events: ${ctx.events.length}\n\n` +
      `Try asking me to:\n` +
      `- "Create tasks: Finish OS Lab high 45m and Revise DBMS tomorrow"\n` +
      `- "Suggest my top 3 priorities"\n` +
      `- "Generate my schedule for today"\n` +
      `- "Summarize my journal entries"\n` +
      `- "Analyze my productivity patterns"`;
  }

  return { reply, suggestedTasks, suggestedSchedule };
};

exports.askAssistant = async (req, res) => {
  try {
    const { prompt, mode } = req.body;
    const ctx = getUserContext(req.userId);
    const fallback = buildRuleBasedResponse(mode, prompt || "", ctx);

    let provider = "rule-based";
    let reply = fallback.reply;

    if (process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY) {
      try {
        const systemPrompt = `You are Daybook AI, a concise personal productivity assistant. Use ONLY the user's real workspace data provided below; never invent tasks or dates. Distinguish clearly between user facts and AI suggestions.\n\nUser Data JSON:\n${JSON.stringify({
          today: ctx.today,
          pendingTasks: ctx.pendingTasks.slice(0, 15),
          overdueTasks: ctx.overdueTasks.slice(0, 10),
          habits: ctx.habits,
          goals: ctx.goals,
          recentJournal: ctx.journals.slice(0, 5),
          upcomingEvents: ctx.events.slice(0, 8),
        })}`;

        const llm = await callExternalLLM(systemPrompt, prompt || `Run assistant mode: ${mode}`);
        if (llm) {
          provider = llm.provider;
          reply = llm.text;
        }
      } catch (err) {
        console.error("AI provider fallback triggered:", err.message);
      }
    }

    res.json({
      provider,
      isAiGenerated: true,
      requiresConfirmation:
        fallback.suggestedTasks.length > 0 || fallback.suggestedSchedule.length > 0,
      reply,
      suggestedTasks: fallback.suggestedTasks,
      suggestedSchedule: fallback.suggestedSchedule,
      contextStats: {
        pendingTasks: ctx.pendingTasks.length,
        overdueTasks: ctx.overdueTasks.length,
        habitsTotal: ctx.habits.length,
        activeGoals: ctx.goals.filter((g) => g.status !== "Completed").length,
        journalCount: ctx.journals.length,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.confirmSuggestions = (req, res) => {
  try {
    const { tasksToCreate, scheduleSlots } = req.body;
    let createdTasks = 0;
    let scheduledBlocks = 0;

    db.transaction(() => {
      if (Array.isArray(tasksToCreate)) {
        const insTask = db.prepare(
          `INSERT INTO tasks (title, priority, category, due_date, estimated_minutes, user_id)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        for (const t of tasksToCreate) {
          if (!t?.title?.trim()) continue;
          insTask.run(
            t.title.trim().slice(0, 100),
            ["Low", "Medium", "High"].includes(t.priority) ? t.priority : "Medium",
            t.category || "General",
            t.dueDate || "",
            Number(t.estimatedMinutes) || 30,
            req.userId
          );
          createdTasks += 1;
        }
      }

      if (Array.isArray(scheduleSlots)) {
        const insSlot = db.prepare(
          `INSERT INTO scheduled_items (user_id, task_id, schedule_date, start_time, end_time, period, block_title)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        const updTask = db.prepare(
          `UPDATE tasks SET scheduled_date = ?, scheduled_start = ?, scheduled_end = ?, day_period = ?
           WHERE id = ? AND user_id = ?`
        );
        for (const s of scheduleSlots) {
          if (!s?.startTime || !s?.endTime || !s?.title) continue;
          const date = s.date || getLocalDateStr();
          let validTaskId = null;
          if (s.taskId) {
            const own = db.prepare("SELECT id FROM tasks WHERE id = ? AND user_id = ?").get(s.taskId, req.userId);
            if (own) validTaskId = own.id;
          }
          insSlot.run(req.userId, validTaskId, date, s.startTime, s.endTime, s.period || "Morning", s.title);
          if (validTaskId) updTask.run(date, s.startTime, s.endTime, s.period || "Morning", validTaskId, req.userId);
          scheduledBlocks += 1;
        }
      }
    })();

    logActivity(
      req.userId,
      null,
      "created",
      `Confirmed AI suggestions: ${createdTasks} task(s), ${scheduledBlocks} scheduled block(s)`
    );

    res.status(201).json({
      message: `Applied ${createdTasks} task(s) and ${scheduledBlocks} scheduled block(s)`,
      createdTasks,
      scheduledBlocks,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
