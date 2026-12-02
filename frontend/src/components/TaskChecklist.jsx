import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Trash2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Play,
  Repeat,
  Clock3,
  CheckSquare,
  ListChecks,
  Target,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import SubtaskList from "./SubtaskList";
import {
  CATEGORIES,
  CATEGORY_COLORS,
  PRIORITIES,
  RECURRENCES,
  STATUSES,
  isOverdue,
  parseTags,
} from "../utils/taskUtils";

const PRIORITY_RANK = { High: 3, Medium: 2, Low: 1 };

function TaskChecklist({ tasks, fetchTasks, goals = [] }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [selectedIds, setSelectedIds] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [saving, setSaving] = useState(false);

  const notifySync = () => window.dispatchEvent(new CustomEvent("tasks-updated"));

  const toggleStatus = async (task) => {
    try {
      await API.put(`/tasks/${task.id}`, {
        status: task.status === "Completed" ? "Pending" : "Completed",
      });
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Unable to update task");
    }
  };

  const changeStatus = async (task, status) => {
    try {
      await API.put(`/tasks/${task.id}`, { status });
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Unable to change status");
    }
  };

  const deleteTask = async (id) => {
    if (!window.confirm("Move this task to trash?")) return;
    try {
      await API.delete(`/tasks/${id}`);
      toast.success("Task moved to trash");
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Unable to delete task");
    }
  };

  const startEdit = (task) => {
    setEditingId(task.id);
    setExpandedId(task.id);
    setEditData({
      title: task.title,
      description: task.description || "",
      priority: task.priority,
      status: task.status,
      category: task.category || "General",
      dueDate: task.dueDate || "",
      tags: task.tags || "",
      estimatedMinutes: task.estimatedMinutes || 30,
      recurrence: task.recurrence || "None",
      goalId: task.goalId || "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditData({});
  };

  const saveEdit = async (taskId) => {
    if (!editData.title?.trim()) {
      toast.error("Title cannot be empty");
      return;
    }

    setSaving(true);
    try {
      await API.put(`/tasks/${taskId}`, {
        ...editData,
        goalId: editData.goalId ? Number(editData.goalId) : null,
      });
      toast.success("Task updated");
      setEditingId(null);
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Unable to update task");
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const list = tasks.filter((t) => {
      if (tab !== "All" && t.status !== tab) return false;
      if (categoryFilter !== "All" && (t.category || "General") !== categoryFilter) return false;
      if (priorityFilter !== "All" && t.priority !== priorityFilter) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "dueDate") {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (sortBy === "priority") {
        return (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
      }
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
  }, [tasks, tab, categoryFilter, priorityFilter, sortBy]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((t) => t.id));
    }
  };

  const runBulk = async (action, value) => {
    if (selectedIds.length === 0) return;
    try {
      await API.post("/tasks/bulk", { taskIds: selectedIds, action, value });
      toast.success(`Updated ${selectedIds.length} task(s)`);
      setSelectedIds([]);
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Bulk update failed");
    }
  };

  return (
    <div className="mytasks-card">
      <div className="mytasks-header">
        <div className="mytasks-title-group">
          <h4>Tasks</h4>
          <span className="mytasks-count-pill">{filtered.length}</span>
        </div>

        <div className="mytasks-tabs">
          {["All", "Pending", "In Progress", "Completed"].map((t) => (
            <button
              key={t}
              className={`mytasks-tab ${tab === t ? "active" : ""}`}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="mytasks-filters">
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="All">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p} Priority
            </option>
          ))}
        </select>

        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="newest">Sort: Newest</option>
          <option value="dueDate">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
        </select>

        {filtered.length > 0 && (
          <button className="btn-inline-subtle" onClick={toggleSelectAll}>
            <CheckSquare size={14} />
            {selectedIds.length === filtered.length ? "Unselect All" : "Select All"}
          </button>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="bulk-bar">
          <span>{selectedIds.length} selected</span>
          <div className="bulk-bar-actions">
            <button onClick={() => runBulk("status", "Completed")}>Mark Done</button>
            <button onClick={() => runBulk("status", "In Progress")}>In Progress</button>
            <button onClick={() => runBulk("priority", "High")}>Set High</button>
            <button className="danger" onClick={() => runBulk("delete")}>
              Trash
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="mytasks-empty">No matching tasks found.</p>
      ) : (
        <div className="mytasks-list">
          {filtered.map((task) => {
            const expanded = expandedId === task.id;
            const isEditing = editingId === task.id;
            const overdue = isOverdue(task);
            const catStyle = CATEGORY_COLORS[task.category] || CATEGORY_COLORS.General;
            const tags = parseTags(task.tags);

            return (
              <div
                key={task.id}
                className={`mytasks-row-wrap priority-border-${task.priority.toLowerCase()}`}
              >
                <div className="mytasks-row">
                  <input
                    type="checkbox"
                    className="bulk-checkbox"
                    checked={selectedIds.includes(task.id)}
                    onChange={() => toggleSelect(task.id)}
                    title="Select for bulk action"
                  />

                  <label className="mytasks-check">
                    <input
                      type="checkbox"
                      checked={task.status === "Completed"}
                      onChange={() => toggleStatus(task)}
                    />
                    <div className="mytasks-title-block">
                      <span
                        className={
                          task.status === "Completed" ? "mytasks-title done" : "mytasks-title"
                        }
                      >
                        {task.title}
                      </span>
                      <div className="mytasks-meta-line">
                        {task.goalTitle && (
                          <span className="meta-chip goal-chip">
                            <Target size={11} />
                            {task.goalTitle}
                          </span>
                        )}
                        {task.subtaskCount > 0 && (
                          <span className="meta-chip">
                            <ListChecks size={12} />
                            {task.completedSubtaskCount}/{task.subtaskCount}
                          </span>
                        )}
                        {task.estimatedMinutes && (
                          <span className="meta-chip">
                            <Clock3 size={12} />
                            {task.estimatedMinutes}m
                          </span>
                        )}
                        {task.recurrence && task.recurrence !== "None" && (
                          <span className="meta-chip repeat">
                            <Repeat size={12} />
                            {task.recurrence}
                          </span>
                        )}
                        {tags.map((tg) => (
                          <span key={tg} className="tag-chip">
                            #{tg}
                          </span>
                        ))}
                      </div>
                    </div>
                  </label>

                  <select
                    className={`status-select status-${task.status
                      .toLowerCase()
                      .replace(/\s+/g, "-")}`}
                    value={task.status}
                    onChange={(e) => changeStatus(task, e.target.value)}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <span
                    className="mytasks-category"
                    style={{ background: catStyle.bg, color: catStyle.text }}
                  >
                    {task.category || "General"}
                  </span>

                  <span className={`mytasks-date ${overdue ? "overdue" : ""}`}>
                    {task.dueDate || "No date"}
                  </span>

                  <button
                    className="mytasks-icon-btn focus"
                    title="Focus on this task"
                    onClick={() => navigate("/focus", { state: { taskId: task.id } })}
                  >
                    <Play size={14} />
                  </button>
                  <button className="mytasks-icon-btn" title="Edit" onClick={() => startEdit(task)}>
                    <Pencil size={15} />
                  </button>
                  <button
                    className="mytasks-icon-btn"
                    title="Subtasks & Details"
                    onClick={() => setExpandedId(expanded ? null : task.id)}
                  >
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  <button
                    className="mytasks-icon-btn danger"
                    title="Move to trash"
                    onClick={() => deleteTask(task.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                {expanded && (
                  <div className="mytasks-expand">
                    {isEditing ? (
                      <div className="edit-task-form">
                        <input
                          type="text"
                          value={editData.title}
                          onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                          placeholder="Task title"
                        />
                        <textarea
                          value={editData.description}
                          onChange={(e) =>
                            setEditData({ ...editData, description: e.target.value })
                          }
                          placeholder="Description"
                        />
                        <div className="edit-form-row">
                          <select
                            value={editData.priority}
                            onChange={(e) => setEditData({ ...editData, priority: e.target.value })}
                          >
                            {PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {p} Priority
                              </option>
                            ))}
                          </select>
                          <select
                            value={editData.status}
                            onChange={(e) => setEditData({ ...editData, status: e.target.value })}
                          >
                            {STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editData.category}
                            onChange={(e) => setEditData({ ...editData, category: e.target.value })}
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <input
                            type="date"
                            value={editData.dueDate}
                            onChange={(e) => setEditData({ ...editData, dueDate: e.target.value })}
                          />
                        </div>
                        <div className="edit-form-row">
                          <input
                            type="text"
                            placeholder="Tags"
                            value={editData.tags}
                            onChange={(e) => setEditData({ ...editData, tags: e.target.value })}
                          />
                          <input
                            type="number"
                            min={5}
                            max={480}
                            value={editData.estimatedMinutes}
                            onChange={(e) =>
                              setEditData({ ...editData, estimatedMinutes: e.target.value })
                            }
                          />
                          <select
                            value={editData.recurrence}
                            onChange={(e) =>
                              setEditData({ ...editData, recurrence: e.target.value })
                            }
                          >
                            {RECURRENCES.map((r) => (
                              <option key={r} value={r}>
                                Repeat: {r}
                              </option>
                            ))}
                          </select>
                          {goals.length > 0 && (
                            <select
                              value={editData.goalId}
                              onChange={(e) => setEditData({ ...editData, goalId: e.target.value })}
                            >
                              <option value="">No Goal</option>
                              {goals.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.title}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className="edit-form-actions">
                          <button
                            className="btn-primary"
                            onClick={() => saveEdit(task.id)}
                            disabled={saving}
                          >
                            {saving ? "Saving..." : "Save"}
                          </button>
                          <button className="btn-ghost" onClick={cancelEdit}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {task.description && <p className="expand-description">{task.description}</p>}
                        <SubtaskList taskId={task.id} onChanged={fetchTasks} />
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default TaskChecklist;
