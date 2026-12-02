import { useCallback, useEffect, useState } from "react";
import {
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Plus,
  Trash2,
  ArrowRightCircle,
  Clock,
  CheckCircle2,
  Save,
} from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";
import { useAuth } from "../context/AuthContext";
import { getLocalDateStr } from "../utils/taskUtils";

function MyDay() {
  const { user } = useAuth();
  const [date, setDate] = useState(getLocalDateStr());
  const [data, setData] = useState(null);
  const [allTasks, setAllTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [priorityText, setPriorityText] = useState("");
  const [priorityTaskId, setPriorityTaskId] = useState("");
  const [quickTaskTitle, setQuickTaskTitle] = useState("");

  const [slotForm, setSlotForm] = useState({
    taskId: "",
    blockTitle: "",
    startTime: "09:00",
    endTime: "10:00",
  });

  const [planNotes, setPlanNotes] = useState({
    morningNote: "",
    afternoonNote: "",
    eveningNote: "",
    reflection: "",
    summary: "",
  });

  const fetchMyDay = useCallback(async () => {
    try {
      const [dayRes, tasksRes] = await Promise.all([
        API.get(`/my-day?date=${date}`),
        API.get("/tasks"),
      ]);
      setData(dayRes.data);
      setAllTasks((tasksRes.data || []).filter((t) => t.status !== "Completed"));
      const p = dayRes.data.plan || {};
      setPlanNotes({
        morningNote: p.morning_note || "",
        afternoonNote: p.afternoon_note || "",
        eveningNote: p.evening_note || "",
        reflection: p.reflection || "",
        summary: p.summary || "",
      });
    } catch (err) {
      console.error("Failed loading My Day:", err);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    fetchMyDay();
  }, [fetchMyDay]);

  const addPriority = async (e) => {
    e.preventDefault();
    if (!priorityText.trim() && !priorityTaskId) return;
    const chosenTask = allTasks.find((t) => String(t.id) === String(priorityTaskId));
    try {
      await API.post("/my-day/priorities", {
        date,
        title: priorityText.trim() || chosenTask?.title,
        taskId: priorityTaskId ? Number(priorityTaskId) : null,
      });
      setPriorityText("");
      setPriorityTaskId("");
      toast.success("Daily priority added");
      fetchMyDay();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add priority");
    }
  };

  const togglePriority = async (p) => {
    try {
      await API.put(`/my-day/priorities/${p.id}`, { completed: !p.completed });
      fetchMyDay();
    } catch {
      toast.error("Failed to update priority");
    }
  };

  const removePriority = async (id) => {
    try {
      await API.delete(`/my-day/priorities/${id}`);
      fetchMyDay();
    } catch {
      toast.error("Failed to delete priority");
    }
  };

  const scheduleBlock = async (e, allowConflict = false) => {
    e?.preventDefault();
    try {
      await API.post("/my-day/schedule", {
        date,
        taskId: slotForm.taskId ? Number(slotForm.taskId) : null,
        blockTitle: slotForm.blockTitle,
        startTime: slotForm.startTime,
        endTime: slotForm.endTime,
        allowConflict,
      });
      setSlotForm({ taskId: "", blockTitle: "", startTime: "10:00", endTime: "11:00" });
      toast.success("Added to daily timeline");
      fetchMyDay();
    } catch (err) {
      if (err.response?.status === 409) {
        if (window.confirm(`${err.response.data.message}. Schedule anyway?`)) {
          scheduleBlock(null, true);
        }
      } else {
        toast.error(err.response?.data?.message || "Could not schedule block");
      }
    }
  };

  const removeSlot = async (id) => {
    try {
      await API.delete(`/my-day/schedule/${id}`);
      fetchMyDay();
    } catch {
      toast.error("Could not remove block");
    }
  };

  const carryForwardAll = async (taskIds) => {
    if (!taskIds.length) return;
    try {
      await API.post("/my-day/carry-forward", { taskIds, targetDate: date });
      toast.success(`Carried forward ${taskIds.length} task(s) to ${date}`);
      fetchMyDay();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Failed to carry forward tasks");
    }
  };

  const quickCreateForToday = async (e) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    try {
      await API.post("/tasks", {
        title: quickTaskTitle.trim(),
        dueDate: date,
        scheduledDate: date,
        priority: "Medium",
      });
      setQuickTaskTitle("");
      toast.success("Task added for today");
      fetchMyDay();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Failed to add task");
    }
  };

  const toggleDayTask = async (task) => {
    try {
      await API.put(`/tasks/${task.id}`, {
        status: task.status === "Completed" ? "Pending" : "Completed",
      });
      fetchMyDay();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Failed to update task");
    }
  };

  const savePlan = async () => {
    try {
      await API.put("/my-day/plan", { date, ...planNotes });
      toast.success("Daily plan & reflection saved");
    } catch {
      toast.error("Failed to save daily plan");
    }
  };

  const summary = data?.dailySummary || {};
  const pct =
    summary.totalTasks > 0 ? Math.round((summary.completedTasks / summary.totalTasks) * 100) : 0;

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <Sun size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              My Day · {user?.name}
            </div>
            <h2>Daily Planner & Timeline</h2>
          </div>

          <div className="content-actions">
            <input
              type="date"
              className="date-picker-pill"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <button className="btn-primary" onClick={savePlan}>
              <Save size={15} /> Save Plan
            </button>
          </div>
        </div>

        <div className="myday-summary-strip">
          <span>
            Tasks: <strong>{summary.completedTasks || 0}/{summary.totalTasks || 0}</strong> ({pct}%)
          </span>
          <span>
            Top Priorities: <strong>{summary.prioritiesDone || 0}/{summary.prioritiesTotal || 0}</strong>
          </span>
          <span>
            Time Blocks: <strong>{summary.scheduledBlocks || 0}</strong>
          </span>
          <span>
            Events: <strong>{data?.eventsToday?.length || 0}</strong>
          </span>
        </div>
      </div>

      {loading ? (
        <p className="mytasks-empty">Loading daily planner...</p>
      ) : (
        <div className="myday-grid">
          <div className="myday-col">
            {/* Top 3 Daily Priorities */}
            <div className="chart-card light">
              <h4>Top 3 Daily Priorities</h4>
              <div className="priority-list-box">
                {(data?.priorities || []).map((p) => (
                  <div key={p.id} className="priority-item-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!p.completed}
                        onChange={() => togglePriority(p)}
                      />
                      <span className={p.completed ? "done" : ""}>{p.title}</span>
                    </label>
                    <button className="mytasks-icon-btn danger" onClick={() => removePriority(p.id)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              {(data?.priorities?.length || 0) < 3 && (
                <form onSubmit={addPriority} className="inline-stack-form">
                  <input
                    type="text"
                    placeholder="Add a key priority..."
                    value={priorityText}
                    onChange={(e) => setPriorityText(e.target.value)}
                  />
                  <select
                    value={priorityTaskId}
                    onChange={(e) => setPriorityTaskId(e.target.value)}
                  >
                    <option value="">Link existing task (optional)</option>
                    {allTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="btn-primary btn-sm">
                    <Plus size={14} /> Add Priority
                  </button>
                </form>
              )}
            </div>

            {/* Morning, Afternoon, Evening Intentions */}
            <div className="chart-card light">
              <h4>Day Sections (Morning / Afternoon / Evening)</h4>
              <div className="period-blocks">
                <div className="period-box">
                  <label className="field-label">
                    <Sunrise size={13} /> Morning Focus
                  </label>
                  <textarea
                    value={planNotes.morningNote}
                    onChange={(e) => setPlanNotes({ ...planNotes, morningNote: e.target.value })}
                    placeholder="What matters most before noon?"
                  />
                </div>
                <div className="period-box">
                  <label className="field-label">
                    <Sunset size={13} /> Afternoon Execution
                  </label>
                  <textarea
                    value={planNotes.afternoonNote}
                    onChange={(e) => setPlanNotes({ ...planNotes, afternoonNote: e.target.value })}
                    placeholder="Meetings, coursework, or deep work..."
                  />
                </div>
                <div className="period-box">
                  <label className="field-label">
                    <Moon size={13} /> Evening Wind-Down
                  </label>
                  <textarea
                    value={planNotes.eveningNote}
                    onChange={(e) => setPlanNotes({ ...planNotes, eveningNote: e.target.value })}
                    placeholder="Review, light practice, or rest..."
                  />
                </div>
              </div>
            </div>

            {/* Daily Tasks + Carry Forward */}
            <div className="chart-card light">
              <div className="card-head-row">
                <h4>Tasks for {date}</h4>
              </div>
              <form onSubmit={quickCreateForToday} className="inline-row-form">
                <input
                  type="text"
                  placeholder="Quick add task for this day..."
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                />
                <button type="submit" className="btn-primary btn-sm">
                  Add
                </button>
              </form>

              {(data?.tasksForDay || []).length === 0 ? (
                <p className="muted-sm">No tasks due or scheduled on {date}.</p>
              ) : (
                <div className="overview-list" style={{ marginTop: 10 }}>
                  {data.tasksForDay.map((t) => (
                    <label key={t.id} className="overview-check-row">
                      <input
                        type="checkbox"
                        checked={t.status === "Completed"}
                        onChange={() => toggleDayTask(t)}
                      />
                      <span className={t.status === "Completed" ? "done" : ""}>{t.title}</span>
                      <span className={`pill ${t.priority.toLowerCase()}`}>{t.priority}</span>
                    </label>
                  ))}
                </div>
              )}

              {(data?.unfinishedCarryForward || []).length > 0 && (
                <div className="carry-forward-box">
                  <div className="card-head-row">
                    <h5>Unfinished Tasks ({data.unfinishedCarryForward.length})</h5>
                    <button
                      className="btn-ghost-light btn-sm"
                      onClick={() =>
                        carryForwardAll(data.unfinishedCarryForward.map((t) => t.id))
                      }
                    >
                      <ArrowRightCircle size={14} /> Carry All to {date}
                    </button>
                  </div>
                  {data.unfinishedCarryForward.slice(0, 5).map((t) => (
                    <div key={t.id} className="carry-row">
                      <span>{t.title}</span>
                      <button
                        className="btn-inline-subtle"
                        onClick={() => carryForwardAll([t.id])}
                      >
                        Move to Today
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="myday-col">
            {/* Hour-by-Hour Timeline */}
            <div className="chart-card light">
              <h4>Schedule Into Time Slots</h4>
              <form onSubmit={(e) => scheduleBlock(e, false)} className="inline-stack-form">
                <select
                  value={slotForm.taskId}
                  onChange={(e) => setSlotForm({ ...slotForm, taskId: e.target.value })}
                >
                  <option value="">Custom time block (or pick existing task)</option>
                  {allTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.priority}] {t.title}
                    </option>
                  ))}
                </select>
                {!slotForm.taskId && (
                  <input
                    type="text"
                    placeholder="Time block title..."
                    value={slotForm.blockTitle}
                    onChange={(e) => setSlotForm({ ...slotForm, blockTitle: e.target.value })}
                  />
                )}
                <div className="form-row">
                  <input
                    type="time"
                    value={slotForm.startTime}
                    onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                  />
                  <input
                    type="time"
                    value={slotForm.endTime}
                    onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                  />
                  <button type="submit" className="btn-primary btn-sm">
                    <Clock size={14} /> Block
                  </button>
                </div>
              </form>

              <div className="myday-timeline">
                {(data?.eventsToday || []).map((ev) => (
                  <div key={`ev-${ev.id}`} className="timeline-item event">
                    <span className="timeline-time">
                      {ev.start_time}–{ev.end_time}
                    </span>
                    <div className="timeline-body">
                      <strong>Event: {ev.title}</strong>
                      {ev.location && <span>{ev.location}</span>}
                    </div>
                  </div>
                ))}

                {(data?.scheduledItems || []).length === 0 ? (
                  <p className="muted-sm" style={{ marginTop: 12 }}>
                    No time blocks scheduled yet.
                  </p>
                ) : (
                  data.scheduledItems.map((item) => (
                    <div key={item.id} className="timeline-item">
                      <span className="timeline-time">
                        {item.start_time}–{item.end_time}
                      </span>
                      <div className="timeline-body">
                        <strong>
                          {item.taskStatus === "Completed" && (
                            <CheckCircle2 size={13} style={{ marginRight: 4, color: "#22c55e" }} />
                          )}
                          {item.block_title}
                        </strong>
                        <span>{item.period}</span>
                      </div>
                      <button
                        className="mytasks-icon-btn danger"
                        onClick={() => removeSlot(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Daily Reflection & Summary */}
            <div className="chart-card light">
              <h4>Daily Summary & Reflection</h4>
              <div className="period-blocks">
                <div className="period-box">
                  <label className="field-label">Reflection</label>
                  <textarea
                    value={planNotes.reflection}
                    onChange={(e) => setPlanNotes({ ...planNotes, reflection: e.target.value })}
                    placeholder="How did today go? Any blockers or wins?"
                  />
                </div>
                <div className="period-box">
                  <label className="field-label">End-of-Day Summary</label>
                  <textarea
                    value={planNotes.summary}
                    onChange={(e) => setPlanNotes({ ...planNotes, summary: e.target.value })}
                    placeholder="Key takeaway to carry into tomorrow..."
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export default MyDay;
