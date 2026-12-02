import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, CheckCheck, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const boxRef = useRef(null);
  const notifiedIdsRef = useRef(new Set());
  const navigate = useNavigate();

  const loadNotifications = () => {
    API.get("/notifications")
      .then((res) => {
        const list = res.data?.notifications || [];
        const prefs = res.data?.preferences;
        setItems(list);
        setUnreadCount(res.data?.unreadCount || 0);

        if (
          prefs?.browser_push &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          window.Notification.permission === "granted"
        ) {
          const unread = list.filter((n) => n.is_read === 0 && !notifiedIdsRef.current.has(n.id));
          if (unread.length > 0) {
            const first = unread[0];
            notifiedIdsRef.current.add(first.id);
            try {
              new window.Notification(first.title, { body: first.message });
            } catch {
              // ignore browser notification restrictions
            }
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
    const refresh = () => loadNotifications();
    window.addEventListener("tasks-updated", refresh);
    window.addEventListener("notifications-updated", refresh);
    const timer = setInterval(loadNotifications, 60 * 1000);
    return () => {
      window.removeEventListener("tasks-updated", refresh);
      window.removeEventListener("notifications-updated", refresh);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const markRead = async (id) => {
    try {
      await API.put(`/notifications/${id}/read`);
      loadNotifications();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch {
      toast.error("Could not update notification");
    }
  };

  const markAllRead = async () => {
    try {
      await API.put("/notifications/read-all");
      loadNotifications();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch {
      toast.error("Failed to mark all read");
    }
  };

  return (
    <div className="notif-wrap" ref={boxRef}>
      <button
        className="topbar-icon-btn"
        onClick={() => setOpen((o) => !o)}
        title="Notifications"
      >
        <Bell size={17} />
        {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
      </button>

      {open && (
        <div className="notif-popover">
          <div className="notif-header">
            <span>Notifications ({unreadCount} unread)</span>
            <div style={{ display: "flex", gap: 6 }}>
              {unreadCount > 0 && (
                <button className="notif-action-link" onClick={markAllRead} title="Mark all read">
                  <CheckCheck size={14} />
                </button>
              )}
              <button
                className="notif-action-link"
                onClick={() => {
                  setOpen(false);
                  navigate("/notifications");
                }}
                title="Open Notification Center"
              >
                <ExternalLink size={14} />
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="notif-empty">All caught up! No active notifications.</div>
          ) : (
            <div className="notif-list">
              {items.slice(0, 7).map((n) => (
                <div key={n.id} className={`notif-item ${n.is_read ? "read" : "unread"}`}>
                  <div className={`notif-type-dot type-${n.type}`} />
                  <div
                    className="notif-info"
                    onClick={() => {
                      setOpen(false);
                      navigate("/notifications");
                    }}
                  >
                    <div className="notif-title">{n.title}</div>
                    <div className="notif-meta">{n.message}</div>
                  </div>
                  {!n.is_read && (
                    <button
                      className="notif-done-btn"
                      title="Mark as read"
                      onClick={() => markRead(n.id)}
                    >
                      <Check size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
