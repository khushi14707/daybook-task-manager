import { useCallback, useEffect, useState } from "react";
import { Target, Plus, Trash2, CheckCircle2, AlertTriangle, Flag } from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";

const GOAL_CATEGORIES = ["Career", "Academic", "Health", "Finance", "Personal", "Skill"];

function Goals() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All"); // All | Active | Completed
  const [showForm, setShowForm] = useState(false);
  const [milestoneInputs, setMilestoneInputs] = useState({});

  const [form, setForm] = useState({
    title: "",
    description: "",
    term: "Short-Term",
    category: "Career",
    targetDate: "",
    milestonesText: "",
  });

  const loadGoals = useCallback(async () => {
    try {
      const res = await API.get("/goals");
      setGoals(res.data || []);
    } catch (err) {
      console.error("Failed loading goals:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoals();
    const sync = () => loadGoals();
    window.addEventListener("tasks-updated", sync);
    return () => window.removeEventListener("tasks-updated", sync);
  }, [loadGoals]);

  const createGoal = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Goal title is required");
      return;
    }
    const milestones = form.milestonesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await API.post("/goals", {
        title: form.title.trim(),
        description: form.description,
        term: form.term,
        category: form.category,
        targetDate: form.targetDate,
        milestones,
      });
      setForm({
        title: "",
        description: "",
        term: "Short-Term",
        category: "Career",
        targetDate: "",
        milestonesText: "",
      });
      setShowForm(false);
      toast.success("Goal created");
      loadGoals();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create goal");
    }
  };

  const addMilestone = async (e, goalId) => {
    e.preventDefault();
    const title = milestoneInputs[goalId]?.trim();
    if (!title) return;
    try {
      await API.post(`/goals/${goalId}/milestones`, { title });
      setMilestoneInputs((prev) => ({ ...prev, [goalId]: "" }));
      loadGoals();
    } catch {
      toast.error("Could not add milestone");
    }
  };

  const toggleMilestone = async (goalId, milestoneId) => {
    try {
      await API.put(`/goals/${goalId}/milestones/${milestoneId}/toggle`);
      loadGoals();
    } catch {
      toast.error("Could not update milestone");
    }
  };

  const markGoalComplete = async (goal) => {
    try {
      await API.put(`/goals/${goal.id}`, {
        status: goal.status === "Completed" ? "Active" : "Completed",
      });
      toast.success(goal.status === "Completed" ? "Goal reopened" : "Goal achieved!");
      loadGoals();
    } catch {
      toast.error("Failed to update goal");
    }
  };

  const deleteGoal = async (id) => {
    if (!window.confirm("Delete this goal and its milestones?")) return;
    try {
      await API.delete(`/goals/${id}`);
      toast.success("Goal deleted");
      loadGoals();
    } catch {
      toast.error("Failed to delete goal");
    }
  };

  const filtered = goals.filter((g) => (filter === "All" ? true : g.status === filter));
  const completedCount = goals.filter((g) => g.status === "Completed").length;
  const overdueCount = goals.filter((g) => g.isOverdue).length;

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <Target size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              Long-Term & Short-Term Vision
            </div>
            <h2>Goal Management</h2>
          </div>

          <div className="content-actions">
            <div className="mytasks-tabs">
              {["All", "Active", "Completed"].map((t) => (
                <button
                  key={t}
                  className={`mytasks-tab ${filter === t ? "active" : ""}`}
                  onClick={() => setFilter(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
              <Plus size={15} /> {showForm ? "Close" : "New Goal"}
            </button>
          </div>
        </div>

        {showForm && (
          <form onSubmit={createGoal} className="add-task-panel goal-form">
            <div className="form-row">
              <input
                type="text"
                placeholder="Goal title (e.g. Complete Full-Stack Capstone)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <select value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })}>
                <option value="Short-Term">Short-Term</option>
                <option value="Long-Term">Long-Term</option>
              </select>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {GOAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                title="Target Date"
              />
            </div>
            <textarea
              placeholder="Why does this goal matter?"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <textarea
              placeholder="Initial milestones (one per line, optional)"
              value={form.milestonesText}
              onChange={(e) => setForm({ ...form, milestonesText: e.target.value })}
            />
            <button type="submit" className="btn-primary">
              Create Goal
            </button>
          </form>
        )}
      </div>

      <div className="stat-icon-grid">
        <div className="stat-icon-card">
          <div className="stat-icon-badge indigo">
            <Target size={20} />
          </div>
          <div>
            <div className="stat-value">{goals.length}</div>
            <div className="stat-label">Total Goals</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge green">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="stat-value">{completedCount}</div>
            <div className="stat-label">Achieved Goals</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge orange">
            <Flag size={20} />
          </div>
          <div>
            <div className="stat-value">
              {goals.length ? Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length) : 0}%
            </div>
            <div className="stat-label">Average Progress</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge red">
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="stat-value">{overdueCount}</div>
            <div className="stat-label">Overdue Goals</div>
          </div>
        </div>
      </div>

      {loading ? (
        <p className="mytasks-empty">Loading goals...</p>
      ) : filtered.length === 0 ? (
        <div className="empty-state light">
          <h3>No goals in this view</h3>
          <p>Set a short-term or long-term goal and link milestones & tasks to track progress automatically.</p>
        </div>
      ) : (
        <div className="goals-grid">
          {filtered.map((goal) => (
            <div key={goal.id} className={`goal-card ${goal.isOverdue ? "overdue" : ""}`}>
              <div className="goal-card-head">
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span className="meta-chip">{goal.term}</span>
                  <span className="meta-chip">{goal.category}</span>
                  {goal.isOverdue && (
                    <span className="pill high">Overdue ({goal.target_date})</span>
                  )}
                  {goal.status === "Completed" && <span className="pill completed">Achieved</span>}
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    className="mytasks-icon-btn focus"
                    onClick={() => markGoalComplete(goal)}
                    title={goal.status === "Completed" ? "Reopen" : "Mark Achieved"}
                  >
                    <CheckCircle2 size={16} />
                  </button>
                  <button
                    className="mytasks-icon-btn danger"
                    onClick={() => deleteGoal(goal.id)}
                    title="Delete goal"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <h4>{goal.title}</h4>
              {goal.description && <p className="muted-sm">{goal.description}</p>}

              <div className="goal-progress-row">
                <div className="progress-track light" style={{ flex: 1 }}>
                  <div className="progress-fill" style={{ width: `${goal.progress}%` }} />
                </div>
                <strong>{goal.progress}%</strong>
              </div>

              {goal.target_date && (
                <div className="muted-sm" style={{ marginBottom: 8 }}>
                  Target Date: {goal.target_date}
                </div>
              )}

              <div className="goal-subblock">
                <strong>Milestones ({goal.milestones?.length || 0})</strong>
                {(goal.milestones || []).map((m) => (
                  <label key={m.id} className="overview-check-row">
                    <input
                      type="checkbox"
                      checked={!!m.completed}
                      onChange={() => toggleMilestone(goal.id, m.id)}
                    />
                    <span className={m.completed ? "done" : ""}>{m.title}</span>
                  </label>
                ))}
                <form onSubmit={(e) => addMilestone(e, goal.id)} className="inline-row-form">
                  <input
                    type="text"
                    placeholder="Add milestone..."
                    value={milestoneInputs[goal.id] || ""}
                    onChange={(e) =>
                      setMilestoneInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                  />
                  <button type="submit" className="btn-inline-subtle">
                    Add
                  </button>
                </form>
              </div>

              {(goal.linkedTasks || []).length > 0 && (
                <div className="goal-subblock">
                  <strong>Linked Tasks ({goal.linkedTasks.length})</strong>
                  {goal.linkedTasks.map((t) => (
                    <div key={t.id} className="linked-task-mini">
                      <span className={t.status === "Completed" ? "done" : ""}>{t.title}</span>
                      <span className={`pill ${t.status === "Completed" ? "completed" : "pending"}`}>
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}

export default Goals;
