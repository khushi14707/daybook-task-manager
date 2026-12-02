import { useCallback, useEffect, useState } from "react";
import { Flame, Plus, Trash2, Check, Bell } from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";
import { getLocalDateStr } from "../utils/taskUtils";

const COLORS = ["#6c5ce7", "#22c55e", "#0ea5e9", "#f59e0b", "#ec4899"];

function Habits() {
  const [habits, setHabits] = useState([]);
  const [heatmap, setHeatmap] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    title: "",
    description: "",
    frequencyType: "Daily",
    weeklyTarget: 7,
    reminderTime: "09:00",
    color: "#6c5ce7",
  });

  const loadHabits = useCallback(async () => {
    try {
      const res = await API.get("/habits");
      setHabits(res.data?.habits || []);
      setHeatmap(res.data?.heatmap || []);
    } catch (err) {
      console.error("Failed loading habits:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHabits();
  }, [loadHabits]);

  const createHabit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Habit title is required");
      return;
    }
    try {
      await API.post("/habits", form);
      setForm({
        title: "",
        description: "",
        frequencyType: "Daily",
        weeklyTarget: 7,
        reminderTime: "09:00",
        color: "#6c5ce7",
      });
      setShowForm(false);
      toast.success("Habit created");
      loadHabits();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not create habit");
    }
  };

  const toggleDate = async (habitId, date = getLocalDateStr()) => {
    try {
      await API.post(`/habits/${habitId}/toggle`, { date });
      loadHabits();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Failed to toggle habit");
    }
  };

  const deleteHabit = async (id) => {
    if (!window.confirm("Delete this habit and its history?")) return;
    try {
      await API.delete(`/habits/${id}`);
      toast.success("Habit deleted");
      loadHabits();
    } catch {
      toast.error("Failed to delete habit");
    }
  };

  const today = getLocalDateStr();
  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    return getLocalDateStr(d);
  });

  const completedTodayCount = habits.filter((h) => h.stats?.completedToday).length;
  const bestStreak = habits.reduce((m, h) => Math.max(m, h.stats?.streak || 0), 0);
  const totalMissed7 = habits.reduce((s, h) => s + (h.stats?.missedLast7 || 0), 0);

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <Flame size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              Consistency Engine
            </div>
            <h2>Habit Tracker</h2>
          </div>
          <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
            <Plus size={15} /> {showForm ? "Close" : "New Habit"}
          </button>
        </div>

        {showForm && (
          <form onSubmit={createHabit} className="add-task-panel habit-create-form">
            <div className="form-row">
              <input
                type="text"
                placeholder="Habit title (e.g. 30m DSA Practice)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <select
                value={form.frequencyType}
                onChange={(e) => setForm({ ...form, frequencyType: e.target.value })}
              >
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Custom">Custom</option>
              </select>
              <input
                type="time"
                value={form.reminderTime}
                onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
                title="Reminder time"
              />
            </div>
            <div className="form-row">
              <input
                type="text"
                placeholder="Motivation or cue (optional)"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <div className="color-dots-row">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`color-dot-btn ${form.color === c ? "active" : ""}`}
                    style={{ background: c }}
                    onClick={() => setForm({ ...form, color: c })}
                  />
                ))}
              </div>
              <button type="submit" className="btn-primary">
                Save Habit
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="stat-icon-grid">
        <div className="stat-icon-card">
          <div className="stat-icon-badge green">
            <Check size={20} />
          </div>
          <div>
            <div className="stat-value">
              {completedTodayCount}/{habits.length}
            </div>
            <div className="stat-label">Completed Today</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge orange">
            <Flame size={20} />
          </div>
          <div>
            <div className="stat-value">{bestStreak}d</div>
            <div className="stat-label">Longest Active Streak</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge blue">
            <Bell size={20} />
          </div>
          <div>
            <div className="stat-value">{habits.length}</div>
            <div className="stat-label">Active Habits</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge red">
            <Flame size={20} />
          </div>
          <div>
            <div className="stat-value">{totalMissed7}</div>
            <div className="stat-label">Missed Slots (Last 7d)</div>
          </div>
        </div>
      </div>

      {/* 30-day Consistency Heatmap */}
      <div className="chart-card light" style={{ marginBottom: 20 }}>
        <h4>30-Day Habit Consistency Heatmap</h4>
        <div className="heatmap-grid">
          {heatmap.map((cell) => {
            const ratio = cell.totalHabits === 0 ? 0 : cell.count / cell.totalHabits;
            const level =
              cell.count === 0 ? 0 : ratio >= 0.8 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
            return (
              <div
                key={cell.date}
                className={`heatmap-cell level-${level}`}
                title={`${cell.date}: ${cell.count}/${cell.totalHabits} habits`}
              />
            );
          })}
        </div>
      </div>

      {loading ? (
        <p className="mytasks-empty">Loading habits...</p>
      ) : habits.length === 0 ? (
        <div className="empty-state light">
          <h3>No habits yet</h3>
          <p>Build sustainable daily routines and track your streaks here.</p>
        </div>
      ) : (
        <div className="habits-list">
          {habits.map((habit) => {
            const doneSet = new Set(habit.stats?.completedDates || []);
            return (
              <div key={habit.id} className="habit-card">
                <div className="habit-card-left">
                  <button
                    className={`habit-check-btn ${habit.stats?.completedToday ? "done" : ""}`}
                    style={{ borderColor: habit.color, background: habit.stats?.completedToday ? habit.color : "transparent" }}
                    onClick={() => toggleDate(habit.id, today)}
                  >
                    <Check size={16} />
                  </button>
                  <div>
                    <div className="habit-title-row">
                      <h4>{habit.title}</h4>
                      <span className="meta-chip">{habit.frequency_type}</span>
                      <span className="meta-chip">
                        <Bell size={11} /> {habit.reminder_time}
                      </span>
                    </div>
                    {habit.description && <p className="muted-sm">{habit.description}</p>}
                  </div>
                </div>

                <div className="habit-week-dots">
                  {last7Days.map((d) => {
                    const hit = doneSet.has(d);
                    const lbl = new Date(`${d}T00:00:00`).toLocaleDateString("en-US", {
                      weekday: "narrow",
                    });
                    return (
                      <button
                        key={d}
                        onClick={() => toggleDate(habit.id, d)}
                        className={`habit-day-pill ${hit ? "hit" : ""}`}
                        style={hit ? { background: habit.color, borderColor: habit.color } : {}}
                        title={`${d} (${hit ? "Done" : "Missed"})`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>

                <div className="habit-stats-col">
                  <span>
                    🔥 <strong>{habit.stats?.streak || 0}d</strong> streak
                  </span>
                  <span>
                    7d: <strong>{habit.stats?.weeklyRate || 0}%</strong> · 30d:{" "}
                    <strong>{habit.stats?.monthlyRate || 0}%</strong>
                  </span>
                </div>

                <button
                  className="mytasks-icon-btn danger"
                  onClick={() => deleteHabit(habit.id)}
                  title="Delete habit"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </AppLayout>
  );
}

export default Habits;
