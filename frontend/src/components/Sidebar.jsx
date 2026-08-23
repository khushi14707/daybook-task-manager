import { NavLink, useNavigate } from "react-router-dom";
import { LayoutDashboard, Clock, Trash2, User, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const Sidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const initials = (user?.name || "?").trim().charAt(0).toUpperCase();

  const profileIncomplete = !user?.username || !user?.phone || !user?.occupation;

  return (
    <aside className="app-sidebar">
      <div className="sidebar-brand">
        <span className="brand-mark">Daybook</span>
      </div>

      <button
        className="sidebar-add-btn"
        onClick={() => navigate("/dashboard", { state: { openAdd: true, ts: Date.now() } })}
      >
        <Plus size={16} />
        Add Task
      </button>

      <nav className="sidebar-nav">
        <NavLink to="/dashboard" className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
          <LayoutDashboard size={17} />
          Dashboard
        </NavLink>
        <NavLink to="/recent" className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
          <Clock size={17} />
          Recent Tasks
        </NavLink>
        <NavLink to="/trash" className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
          <Trash2 size={17} />
          Trash
        </NavLink>
        <NavLink to="/profile" className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
          <User size={17} />
          Profile
          {profileIncomplete && <span className="sidebar-dot" />}
        </NavLink>
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user">
          <div className="avatar-circle small">{initials}</div>
          <span>{user?.name}</span>
        </div>
        <button className="sidebar-logout" onClick={logout}>
          Logout
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;