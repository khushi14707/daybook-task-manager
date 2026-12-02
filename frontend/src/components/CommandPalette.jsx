import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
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
  Settings,
  Plus,
  Moon,
  Download,
  Sparkles,
  CheckCircle2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import { useTheme } from "../context/ThemeContext";

function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [tasks, setTasks] = useState([]);

  useEffect(() => {
    if (!open) return;
    API.get("/tasks")
      .then((res) => setTasks(res.data || []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
        else window.dispatchEvent(new CustomEvent("open-command-palette"));
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleClose = () => {
    setQuery("");
    onClose();
  };

  const runAction = (fn) => {
    fn();
    handleClose();
  };

  const commands = useMemo(
    () => [
      { id: "new-task", label: "Create New Task", hint: "Action", icon: Plus, run: () => navigate("/tasks", { state: { openAdd: true, ts: Date.now() } }) },
      { id: "go-dashboard", label: "Dashboard Overview", hint: "Workspace", icon: LayoutDashboard, run: () => navigate("/dashboard") },
      { id: "go-my-day", label: "My Day — Daily Planner", hint: "Workspace", icon: Sun, run: () => navigate("/my-day") },
      { id: "go-calendar", label: "Smart Calendar & Events", hint: "Workspace", icon: CalendarDays, run: () => navigate("/calendar") },
      { id: "go-tasks", label: "All Tasks (List & Kanban)", hint: "Workspace", icon: CheckSquare, run: () => navigate("/tasks") },
      { id: "go-goals", label: "Goals & Milestones", hint: "Productivity", icon: Target, run: () => navigate("/goals") },
      { id: "go-habits", label: "Habit Tracker", hint: "Productivity", icon: Flame, run: () => navigate("/habits") },
      { id: "go-focus", label: "Focus & Pomodoro Timer", hint: "Productivity", icon: Timer, run: () => navigate("/focus") },
      { id: "go-journal", label: "Daybook / Digital Journal", hint: "Personal", icon: BookOpen, run: () => navigate("/journal") },
      { id: "go-notes", label: "Notes Hub", hint: "Personal", icon: FileText, run: () => navigate("/notes") },
      { id: "go-analytics", label: "Productivity Analytics", hint: "Intelligence", icon: BarChart3, run: () => navigate("/analytics") },
      { id: "go-ai", label: "AI Personal Assistant", hint: "Intelligence", icon: Bot, run: () => navigate("/assistant") },
      { id: "go-notif", label: "Notification Center", hint: "Intelligence", icon: Bell, run: () => navigate("/notifications") },
      { id: "go-settings", label: "Settings & Backup", hint: "Account", icon: Settings, run: () => navigate("/settings") },
      { id: "toggle-theme", label: `Switch to ${theme === "light" ? "Dark" : "Light"} Theme`, hint: "Theme", icon: theme === "light" ? Moon : Sun, run: () => toggleTheme() },
      {
        id: "seed-demo",
        label: "Populate Complete Demo Workspace",
        hint: "Demo",
        icon: Sparkles,
        run: async () => {
          try {
            await API.post("/tasks/seed-demo");
            toast.success("Demo data populated across all modules!");
            window.dispatchEvent(new CustomEvent("tasks-updated"));
          } catch {
            toast.error("Could not load demo data");
          }
        },
      },
      {
        id: "export-csv",
        label: "Export Tasks to CSV",
        hint: "Export",
        icon: Download,
        run: async () => {
          try {
            const res = await API.get("/tasks/export?format=csv", { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", "daybook-tasks.csv");
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success("Exported tasks as CSV");
          } catch {
            toast.error("Failed to export tasks");
          }
        },
      },
    ],
    [navigate, theme, toggleTheme]
  );

  const q = query.trim().toLowerCase();
  const filteredCommands = commands.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
  );
  const filteredTasks = q
    ? tasks
        .filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            (t.category || "").toLowerCase().includes(q) ||
            (t.tags || "").toLowerCase().includes(q)
        )
        .slice(0, 5)
    : [];

  if (!open) return null;

  return (
    <div className="cmd-backdrop" onClick={handleClose}>
      <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={18} />
          <input
            autoFocus
            type="text"
            placeholder="Jump to module, run action, or search tasks..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="cmd-close" onClick={handleClose} title="Close (Esc)">
            <X size={16} />
          </button>
        </div>

        <div className="cmd-body">
          {filteredTasks.length > 0 && (
            <div className="cmd-section">
              <div className="cmd-section-title">Matching Tasks</div>
              {filteredTasks.map((task) => (
                <button
                  key={task.id}
                  className="cmd-item"
                  onClick={() => runAction(() => navigate("/tasks"))}
                >
                  <CheckCircle2 size={16} />
                  <span className="cmd-item-label">{task.title}</span>
                  <span className={`pill ${task.priority.toLowerCase()}`}>{task.priority}</span>
                </button>
              ))}
            </div>
          )}

          <div className="cmd-section">
            <div className="cmd-section-title">Navigation & Commands</div>
            {filteredCommands.length === 0 ? (
              <p className="cmd-empty">No matching commands.</p>
            ) : (
              filteredCommands.map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button key={cmd.id} className="cmd-item" onClick={() => runAction(cmd.run)}>
                    <Icon size={16} />
                    <span className="cmd-item-label">{cmd.label}</span>
                    <span className="cmd-item-hint">{cmd.hint}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="cmd-footer">
          <span>Press <kbd>Esc</kbd> to close</span>
          <span>Shortcut: <kbd>Ctrl</kbd> + <kbd>K</kbd></span>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
