import { useCallback, useEffect, useState } from "react";
import { Bell, Check, CheckCheck, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [prefs, setPrefs] = useState(null);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const res = await API.get("/notifications");
      setNotifications(res.data?.notifications || []);
      setPrefs(res.data?.preferences || null);
    } catch (err) {
      console.error("Failed to load notifications:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const markRead = async (id) => {
    try {
      await API.put(`/notifications/${id}/read`);
      loadAll();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch {
      toast.error("Failed to mark read");
    }
  };

  const markAllRead = async () => {
    try {
      await API.put("/notifications/read-all");
      toast.success("All notifications marked as read");
      loadAll();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch {
      toast.error("Action failed");
    }
  };

  const removeOne = async (id) => {
    try {
      await API.delete(`/notifications/${id}`);
      loadAll();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch {
      toast.error("Delete failed");
    }
  };

  const togglePref = async (key) => {
    if (!prefs) return;
    const map = {
      task_deadlines: "taskDeadlines",
      event_reminders: "eventReminders",
      habit_reminders: "habitReminders",
      goal_deadlines: "goalDeadlines",
      daily_planning: "dailyPlanning",
      browser_push: "browserPush",
    };

    const nextVal = !prefs[key];
    if (key === "browser_push" && nextVal && "Notification" in window) {
      const perm = await window.Notification.requestPermission();
      if (perm !== "granted") {
        toast.error("Browser notification permission was denied");
        return;
      }
    }

    try {
      const res = await API.put("/notifications/preferences", { [map[key]]: nextVal });
      setPrefs(res.data);
      toast.success("Notification preferences saved");
    } catch {
      toast.error("Failed to update preferences");
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === "unread") return n.is_read === 0;
    if (filter !== "all") return n.type === filter;
    return true;
  });

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <Bell size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              Persistent Alerts
            </div>
            <h2>Notification Center</h2>
          </div>

          <div className="content-actions">
            <button className="btn-primary" onClick={markAllRead}>
              <CheckCheck size={15} /> Mark All Read
            </button>
          </div>
        </div>
      </div>

      <div className="notif-center-grid">
        <div className="chart-card light">
          <div className="mytasks-header">
            <div className="mytasks-tabs">
              {[
                ["all", "All"],
                ["unread", "Unread"],
                ["task", "Tasks"],
                ["event", "Events"],
                ["habit", "Habits"],
                ["goal", "Goals"],
              ].map(([k, label]) => (
                <button
                  key={k}
                  className={`mytasks-tab ${filter === k ? "active" : ""}`}
                  onClick={() => setFilter(k)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="mytasks-empty">Loading notifications...</p>
          ) : filtered.length === 0 ? (
            <p className="mytasks-empty">No notifications in this category.</p>
          ) : (
            <div className="notif-center-list">
              {filtered.map((n) => (
                <div key={n.id} className={`notif-center-row ${n.is_read ? "read" : "unread"}`}>
                  <span className={`notif-type-dot type-${n.type}`} />
                  <div className="notif-center-body">
                    <div className="notif-title">{n.title}</div>
                    <div className="notif-meta">{n.message}</div>
                    <div className="activity-time">
                      {n.type.toUpperCase()} · {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {!n.is_read && (
                      <button className="mytasks-icon-btn focus" onClick={() => markRead(n.id)} title="Mark read">
                        <Check size={15} />
                      </button>
                    )}
                    <button className="mytasks-icon-btn danger" onClick={() => removeOne(n.id)} title="Delete">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="chart-card light">
          <h4>Notification Preferences</h4>
          {prefs && (
            <div className="prefs-list">
              {[
                ["task_deadlines", "Task Deadline Alerts"],
                ["event_reminders", "Event Reminders"],
                ["habit_reminders", "Habit Reminders"],
                ["goal_deadlines", "Goal Deadline Alerts"],
                ["daily_planning", "Daily Planning Reminder"],
                ["browser_push", "Browser Push Notifications"],
              ].map(([key, label]) => (
                <label key={key} className="pref-toggle-row">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={!!prefs[key]}
                    onChange={() => togglePref(key)}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

export default Notifications;
