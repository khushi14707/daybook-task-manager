import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckSquare,
  Flame,
  Target,
  Timer,
  CalendarDays,
  Sparkles,
  Sun,
  ArrowRight,
  Bot,
  Plus,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";
import { useAuth } from "../context/AuthContext";
import { getLocalDateStr } from "../utils/taskUtils";

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
};

function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(null);
  const [myDay, setMyDay] = useState(null);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const today = getLocalDateStr();
      const [anRes, dayRes, goalRes] = await Promise.all([
        API.get("/analytics/summary"),
        API.get(`/my-day?date=${today}`),
        API.get("/goals"),
      ]);
      setAnalytics(anRes.data);
      setMyDay(dayRes.data);
      setGoals(goalRes.data || []);
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const onSync = () => loadDashboard();
    window.addEventListener("tasks-updated", onSync);
    return () => window.removeEventListener("tasks-updated", onSync);
  }, [loadDashboard]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await API.post("/tasks/seed-demo");
      toast.success("Daybook demo workspace populated!");
      loadDashboard();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Failed to load demo data");
    } finally {
      setSeeding(false);
    }
  };

  const togglePriority = async (p) => {
    try {
      await API.put(`/my-day/priorities/${p.id}`, { completed: !p.completed });
      loadDashboard();
    } catch {
      toast.error("Could not update priority");
    }
  };

  const kpis = analytics?.kpis || {};
  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const profileIncomplete = !user?.username || !user?.phone || !user?.occupation;

  return (
    <AppLayout>
      {profileIncomplete && (
        <div className="profile-banner">
          <span>Your profile is incomplete — add your username, phone, and occupation.</span>
          <Link to="/profile">Complete profile</Link>
        </div>
      )}

      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              {getGreeting()}, {user?.name} · {todayLabel}
            </div>
            <h2>Daybook Command Center</h2>
          </div>

          <div className="content-actions">
            <button className="btn-ghost-light" onClick={handleSeedDemo} disabled={seeding}>
              <Sparkles size={15} /> {seeding ? "Loading..." : "Demo Data"}
            </button>
            <button className="btn-ghost-light" onClick={() => navigate("/assistant")}>
              <Bot size={15} /> Ask AI
            </button>
            <button
              className="btn-primary"
              onClick={() => navigate("/tasks", { state: { openAdd: true, ts: Date.now() } })}
            >
              <Plus size={15} /> New Task
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)", textAlign: "center", padding: 48 }}>
          Loading your Daybook overview...
        </p>
      ) : (
        <>
          <div className="stat-icon-grid five-col">
            <div className="stat-icon-card clickable" onClick={() => navigate("/tasks")}>
              <div className="stat-icon-badge blue">
                <CheckSquare size={20} />
              </div>
              <div>
                <div className="stat-value">
                  {kpis.completed || 0}/{kpis.total || 0}
                </div>
                <div className="stat-label">Tasks Done ({kpis.completionRate || 0}%)</div>
              </div>
            </div>

            <div className="stat-icon-card clickable" onClick={() => navigate("/habits")}>
              <div className="stat-icon-badge green">
                <Flame size={20} />
              </div>
              <div>
                <div className="stat-value">{kpis.habitConsistency || 0}%</div>
                <div className="stat-label">Habit Consistency (7d)</div>
              </div>
            </div>

            <div className="stat-icon-card clickable" onClick={() => navigate("/goals")}>
              <div className="stat-icon-badge indigo">
                <Target size={20} />
              </div>
              <div>
                <div className="stat-value">{kpis.avgGoalProgress || 0}%</div>
                <div className="stat-label">{kpis.goalsCount || 0} Active Goals</div>
              </div>
            </div>

            <div className="stat-icon-card clickable" onClick={() => navigate("/focus")}>
              <div className="stat-icon-badge orange">
                <Timer size={20} />
              </div>
              <div>
                <div className="stat-value">
                  {((kpis.totalFocusMinutes || 0) / 60).toFixed(1)}h
                </div>
                <div className="stat-label">Deep Focus · {kpis.streakDays || 0}d Streak</div>
              </div>
            </div>

            <div className="stat-icon-card clickable" onClick={() => navigate("/calendar")}>
              <div className="stat-icon-badge red">
                <CalendarDays size={20} />
              </div>
              <div>
                <div className="stat-value">{kpis.upcomingEventsCount || 0}</div>
                <div className="stat-label">Upcoming Events</div>
              </div>
            </div>
          </div>

          <div className="overview-grid">
            <div className="chart-card light">
              <div className="card-head-row">
                <h4>
                  <Sun size={16} /> Today&apos;s Top Priorities
                </h4>
                <Link to="/my-day" className="inline-link">
                  Open My Day <ArrowRight size={13} />
                </Link>
              </div>
              {myDay?.priorities?.length === 0 ? (
                <p className="mytasks-empty">
                  No daily priorities set yet. Pick your Top 3 in My Day!
                </p>
              ) : (
                <div className="overview-list">
                  {(myDay?.priorities || []).map((p) => (
                    <label key={p.id} className="overview-check-row">
                      <input
                        type="checkbox"
                        checked={!!p.completed}
                        onChange={() => togglePriority(p)}
                      />
                      <span className={p.completed ? "done" : ""}>{p.title}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="card-sub-section">
                <h5>Today&apos;s Schedule & Events</h5>
                {(myDay?.eventsToday?.length || 0) === 0 &&
                (myDay?.scheduledItems?.length || 0) === 0 ? (
                  <p className="muted-sm">No time blocks or events scheduled today.</p>
                ) : (
                  <div className="overview-schedule-list">
                    {(myDay?.eventsToday || []).map((ev) => (
                      <div key={`ev-${ev.id}`} className="overview-slot event">
                        <span>
                          {ev.start_time}–{ev.end_time}
                        </span>
                        <strong>{ev.title}</strong>
                      </div>
                    ))}
                    {(myDay?.scheduledItems || []).map((sl) => (
                      <div key={`sl-${sl.id}`} className="overview-slot">
                        <span>
                          {sl.start_time}–{sl.end_time}
                        </span>
                        <strong>{sl.block_title}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="chart-card light">
              <div className="card-head-row">
                <h4>7-Day Productivity Trend</h4>
                <Link to="/analytics" className="inline-link">
                  Full Analytics <ArrowRight size={13} />
                </Link>
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart
                  data={analytics?.weeklyTrend || []}
                  margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Tasks Done"
                    stroke="#6c5ce7"
                    fill="rgba(108,92,231,0.22)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="habitsChecked"
                    name="Habits"
                    stroke="#22c55e"
                    fill="rgba(34,197,94,0.18)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overview-grid">
            <div className="chart-card light">
              <div className="card-head-row">
                <h4>Active Goals Progress</h4>
                <Link to="/goals" className="inline-link">
                  Manage Goals <ArrowRight size={13} />
                </Link>
              </div>
              {goals.length === 0 ? (
                <p className="mytasks-empty">No goals created yet.</p>
              ) : (
                <div className="goal-mini-list">
                  {goals.slice(0, 4).map((g) => (
                    <div key={g.id} className="goal-mini-row">
                      <div className="goal-mini-head">
                        <span>{g.title}</span>
                        <strong>{g.progress}%</strong>
                      </div>
                      <div className="progress-track light">
                        <div className="progress-fill" style={{ width: `${g.progress}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="chart-card light">
              <div className="card-head-row">
                <h4>Recent Activity</h4>
                <Link to="/tasks" className="inline-link">
                  All Tasks <ArrowRight size={13} />
                </Link>
              </div>
              {(analytics?.recentActivity || []).length === 0 ? (
                <p className="mytasks-empty">No recent activity yet.</p>
              ) : (
                <div className="activity-feed compact">
                  {analytics.recentActivity.slice(0, 6).map((log) => (
                    <div key={log.id} className="activity-row">
                      <span className={`activity-dot action-${log.action}`} />
                      <div className="activity-body">
                        <div className="activity-text">{log.details}</div>
                        <div className="activity-time">
                          {new Date(log.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AppLayout>
  );
}

export default Dashboard;
