import { useState } from "react";
import { Trash2, ChevronDown, ChevronUp, Pencil } from "lucide-react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import SubtaskList from "./SubtaskList";

const CATEGORY_COLORS = {
  General: "#eef2ff",
  Work: "#e0f2fe",
  Personal: "#fce7f3",
  Study: "#fef3c7",
  Health: "#dcfce7",
};

function TaskChecklist({ tasks, fetchTasks }) {
  const [tab, setTab] = useState("All");
  const [expandedId, setExpandedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [saving, setSaving] = useState(false);

  const toggleStatus = async (task) => {
    try {
      await API.put(`/tasks/${task.id}`, {
        status: task.status === "Completed" ? "Pending" : "Completed",
      });
      fetchTasks();
    } catch {
      toast.error("Unable to update task");
    }
  };

  const deleteTask = async (id) => {
    if (!window.confirm("Move this task to trash?")) return;
    try {
      await API.delete(`/tasks/${id}`);
      toast.success("Task moved to trash");
      fetchTasks();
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
      category: task.category || "General",
      dueDate: task.dueDate || "",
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
      await API.put(`/tasks/${taskId}`, editData);
      toast.success("Task updated");
      setEditingId(null);
      fetchTasks();
    } catch {
      toast.error("Unable to update task");
    } finally {
      setSaving(false);
    }
  };

  const filtered = tasks.filter((t) => {
    if (tab === "Pending") return t.status !== "Completed";
    if (tab === "Completed") return t.status === "Completed";
    return true;
  });

  return (
    <div className="mytasks-card">
      <div className="mytasks-header">
        <h4>My Tasks</h4>
        <div className="mytasks-tabs">
          {["All", "Pending", "Completed"].map((t) => (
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

      {filtered.length === 0 ? (
        <p className="mytasks-empty">No tasks here.</p>
      ) : (
        <div className="mytasks-list">
          {filtered.map((task) => {
            const expanded = expandedId === task.id;
            const isEditing = editingId === task.id;

            return (
              <div key={task.id} className="mytasks-row-wrap">
                <div className="mytasks-row">
                  <label className="mytasks-check">
                    <input
                      type="checkbox"
                      checked={task.status === "Completed"}
                      onChange={() => toggleStatus(task)}
                    />
                    <span className={task.status === "Completed" ? "mytasks-title done" : "mytasks-title"}>
                      {task.title}
                    </span>
                  </label>

                  <span
                    className="mytasks-category"
                    style={{ background: CATEGORY_COLORS[task.category] || "#f3f4f6" }}
                  >
                    {task.category || "General"}
                  </span>

                  <span className="mytasks-date">{task.dueDate || "No date"}</span>

                  <button className="mytasks-icon-btn" onClick={() => startEdit(task)}>
                    <Pencil size={15} />
                  </button>
                  <button
                    className="mytasks-icon-btn"
                    onClick={() => setExpandedId(expanded ? null : task.id)}
                  >
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  <button className="mytasks-icon-btn danger" onClick={() => deleteTask(task.id)}>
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
                          onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                          placeholder="Description"
                        />
                        <div className="edit-form-row">
                          <select
                            value={editData.priority}
                            onChange={(e) => setEditData({ ...editData, priority: e.target.value })}
                          >
                            <option value="Low">Low Priority</option>
                            <option value="Medium">Medium Priority</option>
                            <option value="High">High Priority</option>
                          </select>
                          <select
                            value={editData.category}
                            onChange={(e) => setEditData({ ...editData, category: e.target.value })}
                          >
                            <option value="General">General</option>
                            <option value="Work">Work</option>
                            <option value="Personal">Personal</option>
                            <option value="Study">Study</option>
                            <option value="Health">Health</option>
                          </select>
                          <input
                            type="date"
                            value={editData.dueDate}
                            onChange={(e) => setEditData({ ...editData, dueDate: e.target.value })}
                          />
                        </div>
                        <div className="edit-form-actions">
                          <button className="btn-primary" onClick={() => saveEdit(task.id)} disabled={saving}>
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
                        <SubtaskList taskId={task.id} />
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