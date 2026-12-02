import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Sun,
  CalendarDays,
  CheckSquare,
  Target,
  Flame,
  Timer,
  BookOpen,
  FileText,
  BarChart3,
  Bot,
  Bell,
  Trash2,
  User,
  Settings,
  Plus,
  Search,
  Moon,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import API from "../services/api.jsx";

const NAV_GROUPS = [
  {
    label: "WORKSPACE",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/my-day", label: "My Day", icon: Sun },
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
      { to: "/tasks", label: "All Tasks", icon: CheckSquare },
    ],
  },
  {
    label: "PRODUCTIVITY",
    items: [
      { to: "/goals", label: "Goals", icon: Target },
      { to: "/habits", label: "Habits", icon: Flame },
      { to: "/focus", label: "Focus Mode", icon: Timer },
    ],
  },
  {
    label: "PERSONAL SPACE",
    items: [
      { to: "/journal", label: "Daybook / Journal", icon: BookOpen },
      { to: "/notes", label: "Notes", icon: FileText },
    ],
  },
  {
    label: "INTELLIGENCE",
    items: [
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/assistant", label: "AI Assistant", icon: Bot },
      { to: "/notifications", label: "Notifications", icon: Bell, badgeKey: "unread" },
    ],
  },
  {
    label: "ACCOUNT",
    items: [
      { to: "/trash", label: "Trash", icon: Trash2 },
      { to: "/profile", label: "Profile", icon: User, dotKey: "profile" },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const Sidebar = ({ openMobile, onCloseMobile, onOpenPalette }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  const initials = (user?.name || "?").trim().charAt(0).toUpperCase();
  const profileIncomplete = !user?.username || !user?.phone || !user?.occupation;

  useEffect(() => {
    let active = true;
    const loadCount = () => {
      API.get("/notifications")
        .then((res) => {
          if (active) setUnreadCount(res.data?.unreadCount || 0);
        })
        .catch(() => {});
    };
    loadCount();
    window.addEventListener("notifications-updated", loadCount);
    window.addEventListener("tasks-updated", loadCount);
    return () => {
      active = false;
      window.removeEventListener("notifications-updated", loadCount);
      window.removeEventListener("tasks-updated", loadCount);
    };
  }, []);

  return (
    <aside className={`app-sidebar ${openMobile ? "open" : ""}`}>
      <div className="sidebar-brand">
        <div>
          <span className="brand-mark">Daybook</span>
          <span className="brand-badge">OS</span>
        </div>
        <button className="sidebar-mobile-close" onClick={onCloseMobile} aria-label="Close menu">
          <X size={18} />
        </button>
      </div>

      <button
        className="sidebar-add-btn"
        onClick={() => {
          onCloseMobile?.();
          navigate("/tasks", { state: { openAdd: true, ts: Date.now() } });
        }}
      >
        <Plus size={16} />
        New Task
      </button>

      <button className="sidebar-cmd-btn" onClick={onOpenPalette}>
        <Search size={14} />
        <span>Command Palette...</span>
        <kbd>Ctrl+K</kbd>
      </button>

      <nav className="sidebar-nav">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="sidebar-group">
            <div className="sidebar-group-label">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => onCloseMobile?.()}
                  className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                  {item.badgeKey === "unread" && unreadCount > 0 && (
                    <span className="sidebar-badge">{unreadCount}</span>
                  )}
                  {item.dotKey === "profile" && profileIncomplete && <span className="sidebar-dot" />}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button className="sidebar-theme-btn" onClick={toggleTheme}>
          {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
          <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
        </button>

        <div className="sidebar-user">
          <div className="avatar-circle small">{initials}</div>
          <div className="sidebar-user-meta">
            <span className="sidebar-user-name">{user?.name}</span>
            <span className="sidebar-user-role">{user?.occupation || "Member"}</span>
          </div>
        </div>

        <button className="sidebar-logout" onClick={logout}>
          <LogOut size={14} />
          Logout
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
