import { useCallback, useEffect, useState } from "react";
import {
  Flame,
  CheckCircle2,
  Clock,
  Target,
  Activity,
  Download,
  Sparkles,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";

function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await API.get("/analytics/summary");
      setData(res.data);
    } catch (err) {
      console.error("Failed to fetch analytics:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
    const onUpdated = () => fetchAnalytics();
    window.addEventListener("tasks-updated", onUpdated);
    return () => window.removeEventListener("tasks-updated", onUpdated);
  }, [fetchAnalytics]);

  const exportCsv = async () => {
    try {
      const res = await API.get("/tasks/export?format=csv", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "daybook-analytics-tasks.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Report exported as CSV");
    } catch {
      toast.error("Export failed");
    }
  };

  const seedDemo = async () => {
    try {
      await API.post("/tasks/seed-demo");
      toast.success("Demo data populated");
      fetchAnalytics();
    } catch {
      toast.error("Failed to load demo data");
    }
  };

  if (loading || !data) {
    return (
      <AppLayout>
        <p style={{ color: "var(--text-muted)", textAlign: "center", padding: 60 }}>
          Loading analytics...
        </p>
      </AppLayout>
    );
  }

  const { kpis, weeklyTrend, categoryBreakdown, priorityBreakdown, recentActivity } = data;

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <div className="greeting-name">Unified Telemetry</div>
          <h2>Analytics & Activity Insights</h2>
        </div>

        <div className="content-actions">
          <button className="btn-ghost-light" onClick={seedDemo}>
            <Sparkles size={15} /> Load Demo Data
          </button>
          <button className="btn-primary" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      <div className="stat-icon-grid five-col">
        <div className="stat-icon-card">
          <div className="stat-icon-badge green">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="stat-value">{kpis.completionRate}%</div>
            <div className="stat-label">Task Completion ({kpis.onTimeRate}% On-Time)</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge blue">
            <Flame size={20} />
          </div>
          <div>
            <div className="stat-value">{kpis.habitConsistency}%</div>
            <div className="stat-label">Habit Consistency (7d)</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge indigo">
            <Target size={20} />
          </div>
          <div>
            <div className="stat-value">{kpis.avgGoalProgress}%</div>
            <div className="stat-label">Goals Avg Progress</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge orange">
            <Clock size={20} />
          </div>
          <div>
            <div className="stat-value">{(kpis.totalFocusMinutes / 60).toFixed(1)}h</div>
            <div className="stat-label">Deep Focus Logged</div>
          </div>
        </div>
        <div className="stat-icon-card">
          <div className="stat-icon-badge red">
            <Flame size={20} />
          </div>
          <div>
            <div className="stat-value">{kpis.streakDays}d</div>
            <div className="stat-label">Active Streak</div>
          </div>
        </div>
      </div>

      <div className="analytics-charts-grid">
        <div className="chart-card light">
          <h4>7-Day Tasks, Habits & Focus Trend</h4>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={weeklyTrend} margin={{ top: 14, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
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
                name="Habits Checked"
                stroke="#0ea5e9"
                fill="rgba(14,165,233,0.18)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="focusMinutes"
                name="Focus Mins"
                stroke="#22c55e"
                fill="rgba(34,197,94,0.18)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card light">
          <h4>Tasks by Category</h4>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={categoryBreakdown} margin={{ top: 14, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
              <XAxis dataKey="category" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="completed" name="Completed" stackId="a" fill="#22c55e" />
              <Bar dataKey="pending" name="Remaining" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="analytics-bottom-grid">
        <div className="chart-card light">
          <h4>Priority Completion Matrix</h4>
          <div className="priority-matrix">
            {priorityBreakdown.map((item) => {
              const pct = item.total === 0 ? 0 : Math.round((item.completed / item.total) * 100);
              return (
                <div key={item.priority} className="matrix-row">
                  <div className="matrix-head">
                    <span className={`pill ${item.priority.toLowerCase()}`}>{item.priority}</span>
                    <span>
                      {item.completed} / {item.total} done ({pct}%)
                    </span>
                  </div>
                  <div className="progress-track light">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="chart-card light">
          <h4>
            <Activity size={16} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
            Audit & Activity Log
          </h4>
          {recentActivity.length === 0 ? (
            <p className="mytasks-empty">No activity recorded yet.</p>
          ) : (
            <div className="activity-feed">
              {recentActivity.map((log) => (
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
    </AppLayout>
  );
}

export default Analytics;
