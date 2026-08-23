import { useState, useEffect, useCallback, useMemo } from "react";
import { useLocation, Link } from "react-router-dom";
import { ListTodo, CheckCircle2, Clock, AlertCircle, Search } from "lucide-react";
import AppLayout from "../components/AppLayout";
import TaskForm from "../components/TaskForm";
import TaskChecklist from "../components/TaskChecklist";
import API from "../services/api.jsx";
import { useAuth } from "../context/AuthContext";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

const PRIORITY_COLORS = { Low: "#22c55e", Medium: "#f59e0b", High: "#ef4444" };
const STATUS_COLORS = { Completed: "#22c55e", Pending: "#f59e0b" };

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
};

const Dashboard = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (location.state?.openAdd) {
      setShowForm(true);
    }
  }, [location.state]);

  const fetchTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const res = await API.get("/tasks");
      setTasks(res.data);
    } catch (err) {
      console.error("Error fetching tasks:", err);
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "Completed").length;
  const pending = total - completed;
  const overdueCount = tasks.filter((t) => {
    if (!t.dueDate || t.status === "Completed") return false;
    return t.dueDate < new Date().toISOString().slice(0, 10);
  }).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  const priorityData = useMemo(
    () => ["Low", "Medium", "High"].map((p) => ({ name: p, count: tasks.filter((t) => t.priority === p).length })),
    [tasks]
  );

  const statusData = useMemo(
    () => [{ name: "Completed", value: completed }, { name: "Pending", value: pending }],
    [completed, pending]
  );

  const searchedTasks = useMemo(() => {
    if (!search.trim()) return tasks;
    return tasks.filter((t) => t.title.toLowerCase().includes(search.trim().toLowerCase()));
  }, [tasks, search]);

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
              {getGreeting()}, {user?.name} 👋
            </div>
            <h2>Let's make today productive.</h2>
          </div>
          <div className="content-actions">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search tasks..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
              {showForm ? "Close" : "+ Add Task"}
            </button>
          </div>
        </div>

        {showForm && (
          <div className="add-task-panel">
            <TaskForm fetchTasks={() => { fetchTasks(); setShowForm(false); }} />
          </div>
        )}
      </div>

      <div className="main-block">
        <div className="stat-icon-grid">
          <div className="stat-icon-card">
            <div className="stat-icon-badge blue"><ListTodo size={20} /></div>
            <div><div className="stat-value">{total}</div><div className="stat-label">Total Tasks</div></div>
          </div>
          <div className="stat-icon-card">
            <div className="stat-icon-badge green"><CheckCircle2 size={20} /></div>
            <div><div className="stat-value">{completed}</div><div className="stat-label">Completed</div></div>
          </div>
          <div className="stat-icon-card">
            <div className="stat-icon-badge orange"><Clock size={20} /></div>
            <div><div className="stat-value">{pending}</div><div className="stat-label">Pending</div></div>
          </div>
          <div className="stat-icon-card">
            <div className="stat-icon-badge red"><AlertCircle size={20} /></div>
            <div><div className="stat-value">{overdueCount}</div><div className="stat-label">Overdue</div></div>
          </div>
        </div>

        <div className="dashboard-main-grid">
          <div className="dashboard-col-left">
            {loadingTasks ? (
              <p style={{ color: "#6b7280", textAlign: "center", padding: 40 }}>Loading tasks...</p>
            ) : (
              <TaskChecklist tasks={searchedTasks} fetchTasks={fetchTasks} />
            )}
          </div>

          <div className="dashboard-col-right">
            <div className="chart-card light">
              <h4>Task Overview</h4>
              {total > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                      {statusData.map((entry) => (
                        <Cell key={entry.name} fill={STATUS_COLORS[entry.name]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e5e7eb" }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="chart-empty">No data yet</p>
              )}
              <div className="progress-track light" style={{ marginTop: 8 }}>
                <div className="progress-fill" style={{ width: `${percent}%` }} />
              </div>
              <div className="progress-label">{percent}% complete</div>
            </div>

            <div className="chart-card light">
              <h4>Top Priorities</h4>
              <div className="priority-legend">
                {priorityData.map((p) => (
                  <div className="priority-legend-row" key={p.name}>
                    <span className="dot" style={{ background: PRIORITY_COLORS[p.name] }} />
                    <span className="priority-legend-name">{p.name}</span>
                    <span className="priority-legend-count">{p.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default Dashboard;