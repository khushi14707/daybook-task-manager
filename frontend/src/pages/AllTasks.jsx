import { useState, useEffect, useCallback, useMemo } from "react";
import { useLocation } from "react-router-dom";
import {
  Search,
  LayoutList,
  Kanban,
  Download,
  Zap,
} from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import TaskForm from "../components/TaskForm";
import TaskChecklist from "../components/TaskChecklist";
import KanbanBoard from "../components/KanbanBoard";
import API from "../services/api.jsx";
import { parseSmartTask } from "../utils/taskUtils";

function AllTasks() {
  const location = useLocation();
  const [tasks, setTasks] = useState([]);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(Boolean(location.state?.openAdd));
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("list"); // list | kanban
  const [smartInput, setSmartInput] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [tRes, gRes] = await Promise.all([API.get("/tasks"), API.get("/goals")]);
      setTasks(tRes.data || []);
      setGoals(gRes.data || []);
    } catch (err) {
      console.error("Error loading tasks:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const onUpdated = () => fetchData();
    window.addEventListener("tasks-updated", onUpdated);
    return () => window.removeEventListener("tasks-updated", onUpdated);
  }, [fetchData]);

  const parsedSmart = useMemo(() => parseSmartTask(smartInput), [smartInput]);

  const handleSmartSubmit = async (e) => {
    e.preventDefault();
    if (!parsedSmart.title) {
      toast.error("Type a task title first");
      return;
    }
    try {
      await API.post("/tasks", parsedSmart);
      setSmartInput("");
      toast.success("Task created!");
      fetchData();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to create task");
    }
  };

  const handleExportCsv = async () => {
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
      toast.success("Exported CSV");
    } catch {
      toast.error("Export failed");
    }
  };

  const searchedTasks = useMemo(() => {
    if (!search.trim()) return tasks;
    const q = search.trim().toLowerCase();
    return tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q) ||
        (t.tags || "").toLowerCase().includes(q) ||
        (t.goalTitle || "").toLowerCase().includes(q)
    );
  }, [tasks, search]);

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">Task Management</div>
            <h2>All Tasks</h2>
          </div>

          <div className="content-actions">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search title, #tag, goal..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button className="btn-ghost-light" onClick={handleExportCsv}>
              <Download size={15} /> CSV
            </button>

            <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
              {showForm ? "Close" : "+ Add Task"}
            </button>
          </div>
        </div>

        <form className="smart-add-bar" onSubmit={handleSmartSubmit}>
          <Zap size={16} className="smart-icon" />
          <input
            type="text"
            value={smartInput}
            onChange={(e) => setSmartInput(e.target.value)}
            placeholder='Smart Quick Add: e.g. "Revise OS Notes @tomorrow !high #Study ~45m #exam"'
          />
          {smartInput.trim() && (
            <div className="smart-preview">
              <span className={`pill ${parsedSmart.priority.toLowerCase()}`}>
                {parsedSmart.priority}
              </span>
              <span className="meta-chip">{parsedSmart.category}</span>
              {parsedSmart.dueDate && <span className="meta-chip">{parsedSmart.dueDate}</span>}
              <span className="meta-chip">{parsedSmart.estimatedMinutes}m</span>
            </div>
          )}
          <button type="submit" className="smart-add-btn">
            Quick Add
          </button>
        </form>

        {showForm && (
          <div className="add-task-panel">
            <TaskForm
              goals={goals}
              fetchTasks={() => {
                fetchData();
                setShowForm(false);
              }}
            />
          </div>
        )}
      </div>

      <div className="workspace-toolbar">
        <div className="view-switcher">
          <button className={viewMode === "list" ? "active" : ""} onClick={() => setViewMode("list")}>
            <LayoutList size={15} /> List View
          </button>
          <button
            className={viewMode === "kanban" ? "active" : ""}
            onClick={() => setViewMode("kanban")}
          >
            <Kanban size={15} /> Kanban Board
          </button>
        </div>

        <div className="workspace-progress-pill">
          <span>Active Tasks</span>
          <strong>{tasks.filter((t) => t.status !== "Completed").length}</strong>
        </div>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)", textAlign: "center", padding: 40 }}>
          Loading tasks...
        </p>
      ) : viewMode === "kanban" ? (
        <KanbanBoard tasks={searchedTasks} fetchTasks={fetchData} />
      ) : (
        <TaskChecklist tasks={searchedTasks} fetchTasks={fetchData} goals={goals} />
      )}
    </AppLayout>
  );
}

export default AllTasks;
