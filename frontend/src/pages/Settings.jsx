import { useCallback, useEffect, useState } from "react";
import {
  Settings as SettingsIcon,
  Download,
  Upload,
  Printer,
  Sun,
  Moon,
  Database,
} from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";

function Settings() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [duplicateMode, setDuplicateMode] = useState("skip");
  const [restoring, setRestoring] = useState(false);
  const [reportData, setReportData] = useState(null);

  const loadHistory = useCallback(async () => {
    try {
      const [hRes, aRes] = await Promise.all([
        API.get("/backup/history"),
        API.get("/analytics/summary"),
      ]);
      setHistory(hRes.data || []);
      setReportData(aRes.data || null);
    } catch (err) {
      console.error("Settings load error:", err);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const downloadEndpoint = async (url, filename) => {
    try {
      const res = await API.get(url, { responseType: "blob" });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success(`Downloaded ${filename}`);
      loadHistory();
    } catch {
      toast.error(`Failed exporting ${filename}`);
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await API.post("/backup/restore", {
        backup: parsed,
        duplicateMode,
      });
      toast.success(res.data.message);
      loadHistory();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid backup JSON file");
    } finally {
      setRestoring(false);
      e.target.value = "";
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <AppLayout>
      <div className="header-block no-print">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <SettingsIcon size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              System & Data Management
            </div>
            <h2>Settings, Export & Backup</h2>
          </div>
          <button className="btn-ghost-light" onClick={toggleTheme}>
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            Switch to {theme === "light" ? "Dark" : "Light"} Mode
          </button>
        </div>
      </div>

      <div className="settings-grid no-print">
        <div className="chart-card light">
          <h4>
            <Download size={16} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
            Export & Reports
          </h4>
          <p className="muted-sm" style={{ marginBottom: 14 }}>
            Download individual modules or generate a print-ready PDF productivity report.
          </p>
          <div className="export-buttons-grid">
            <button
              className="btn-ghost-light"
              onClick={() => downloadEndpoint("/tasks/export?format=csv", "daybook-tasks.csv")}
            >
              Export Tasks (CSV)
            </button>
            <button
              className="btn-ghost-light"
              onClick={() =>
                downloadEndpoint("/backup/export/journal?format=csv", "daybook-journal.csv")
              }
            >
              Export Journal (CSV)
            </button>
            <button
              className="btn-ghost-light"
              onClick={() =>
                downloadEndpoint("/backup/export/journal?format=json", "daybook-journal.json")
              }
            >
              Export Journal (JSON)
            </button>
            <button
              className="btn-ghost-light"
              onClick={() => downloadEndpoint("/backup/export/notes?format=md", "daybook-notes.md")}
            >
              Export Notes (Markdown)
            </button>
            <button
              className="btn-ghost-light"
              onClick={() =>
                downloadEndpoint("/backup/export/notes?format=json", "daybook-notes.json")
              }
            >
              Export Notes (JSON)
            </button>
            <button className="btn-primary" onClick={handlePrintPdf}>
              <Printer size={15} /> Print / Save PDF Report
            </button>
          </div>
        </div>

        <div className="chart-card light">
          <h4>
            <Database size={16} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
            Full Account Backup & Restore
          </h4>
          <p className="muted-sm" style={{ marginBottom: 14 }}>
            Back up all tasks, goals, milestones, habits, journal entries, notes, events, and daily plans into a single encrypted-account-isolated JSON file.
          </p>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
            <button
              className="btn-primary"
              onClick={() => downloadEndpoint("/backup/full", "daybook-full-backup.json")}
            >
              <Download size={15} /> Download Full Backup (JSON)
            </button>
          </div>

          <div className="restore-box">
            <label className="field-label">Restore from Backup JSON</label>
            <div className="form-row">
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value)}
              >
                <option value="skip">Duplicate Handling: Skip Existing</option>
                <option value="overwrite">Duplicate Handling: Overwrite Matching</option>
              </select>
              <label className="btn-ghost-light upload-label">
                <Upload size={15} />
                {restoring ? "Restoring..." : "Choose Backup File"}
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreFile}
                  hidden
                  disabled={restoring}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="chart-card light no-print" style={{ marginTop: 18 }}>
        <h4>Backup & Restore History</h4>
        {history.length === 0 ? (
          <p className="muted-sm" style={{ marginTop: 8 }}>
            No backups exported or restored yet.
          </p>
        ) : (
          <div className="task-table-wrap" style={{ marginTop: 12 }}>
            <table className="task-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Records</th>
                  <th>Status</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{h.backup_type}</td>
                    <td>{h.record_count}</td>
                    <td>
                      <span className="pill completed">{h.status}</span>
                    </td>
                    <td>{new Date(h.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print-only PDF Productivity Summary */}
      {reportData && (
        <div className="print-report">
          <h1>Daybook Productivity Report</h1>
          <p>
            Account: {user?.name} ({user?.email}) · Generated {new Date().toLocaleDateString()}
          </p>
          <hr />
          <h3>Key Performance Indicators</h3>
          <ul>
            <li>Total Tasks: {reportData.kpis.total} (Completed: {reportData.kpis.completed})</li>
            <li>Task Completion Rate: {reportData.kpis.completionRate}%</li>
            <li>On-Time Delivery Rate: {reportData.kpis.onTimeRate}%</li>
            <li>Habit Consistency (7d): {reportData.kpis.habitConsistency}%</li>
            <li>Active Goals Average Progress: {reportData.kpis.avgGoalProgress}%</li>
            <li>Deep Focus Hours Logged: {(reportData.kpis.totalFocusMinutes / 60).toFixed(1)}h</li>
            <li>Active Productivity Streak: {reportData.kpis.streakDays} days</li>
          </ul>
        </div>
      )}
    </AppLayout>
  );
}

export default Settings;
