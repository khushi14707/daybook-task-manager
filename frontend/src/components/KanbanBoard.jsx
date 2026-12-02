import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  ListChecks,
  Play,
  Repeat,
  Calendar,
} from "lucide-react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import { CATEGORY_COLORS, isOverdue, parseTags } from "../utils/taskUtils";

const COLUMNS = [
  { key: "Pending", label: "To Do", accent: "#f59e0b" },
  { key: "In Progress", label: "In Progress", accent: "#6366f1" },
  { key: "Completed", label: "Completed", accent: "#22c55e" },
];

function KanbanBoard({ tasks, fetchTasks }) {
  const navigate = useNavigate();
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const moveTask = async (taskId, nextStatus) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === nextStatus) return;

    try {
      await API.put(`/tasks/${taskId}`, { status: nextStatus });
      toast.success(`Moved to ${nextStatus}`);
      fetchTasks();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Unable to move task");
    }
  };

  const handleDrop = (e, colKey) => {
    e.preventDefault();
    const id = Number(e.dataTransfer.getData("text/plain")) || draggingId;
    setDragOverCol(null);
    setDraggingId(null);
    if (id) moveTask(id, colKey);
  };

  return (
    <div className="kanban-grid">
      {COLUMNS.map((col, colIndex) => {
        const colTasks = tasks.filter((t) => t.status === col.key);
        const isOver = dragOverCol === col.key;

        return (
          <div
            key={col.key}
            className={`kanban-column ${isOver ? "drag-over" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.key);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, col.key)}
          >
            <div className="kanban-col-header">
              <div className="kanban-col-title">
                <span className="kanban-dot" style={{ background: col.accent }} />
                <h4>{col.label}</h4>
              </div>
              <span className="kanban-count">{colTasks.length}</span>
            </div>

            <div className="kanban-cards">
              {colTasks.length === 0 ? (
                <div className="kanban-empty">Drop a task here</div>
              ) : (
                colTasks.map((task) => {
                  const catStyle = CATEGORY_COLORS[task.category] || CATEGORY_COLORS.General;
                  const overdue = isOverdue(task);
                  const tags = parseTags(task.tags);
                  const subPct =
                    task.subtaskCount > 0
                      ? Math.round((task.completedSubtaskCount / task.subtaskCount) * 100)
                      : null;

                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingId(task.id);
                        e.dataTransfer.setData("text/plain", String(task.id));
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverCol(null);
                      }}
                      className={`kanban-card priority-border-${task.priority.toLowerCase()} ${
                        draggingId === task.id ? "dragging" : ""
                      }`}
                    >
                      <div className="kanban-card-top">
                        <span
                          className="mytasks-category"
                          style={{ background: catStyle.bg, color: catStyle.text }}
                        >
                          {task.category || "General"}
                        </span>
                        <span className={`pill ${task.priority.toLowerCase()}`}>
                          {task.priority}
                        </span>
                      </div>

                      <h5 className={task.status === "Completed" ? "done" : ""}>{task.title}</h5>

                      {task.description && (
                        <p className="kanban-card-desc">{task.description}</p>
                      )}

                      {tags.length > 0 && (
                        <div className="kanban-tags">
                          {tags.slice(0, 3).map((tg) => (
                            <span key={tg} className="tag-chip">
                              #{tg}
                            </span>
                          ))}
                        </div>
                      )}

                      {subPct !== null && (
                        <div className="kanban-sub-progress">
                          <div className="kanban-sub-label">
                            <span>
                              <ListChecks size={12} /> Subtasks
                            </span>
                            <span>
                              {task.completedSubtaskCount}/{task.subtaskCount}
                            </span>
                          </div>
                          <div className="progress-track light">
                            <div className="progress-fill" style={{ width: `${subPct}%` }} />
                          </div>
                        </div>
                      )}

                      <div className="kanban-card-footer">
                        <div className="kanban-meta">
                          {task.dueDate && (
                            <span className={overdue ? "overdue-text" : ""}>
                              <Calendar size={12} /> {task.dueDate}
                            </span>
                          )}
                          <span>
                            <Clock3 size={12} /> {task.estimatedMinutes || 30}m
                          </span>
                          {task.recurrence && task.recurrence !== "None" && (
                            <span title={`Repeats ${task.recurrence}`}>
                              <Repeat size={12} />
                            </span>
                          )}
                        </div>

                        <div className="kanban-card-actions">
                          {colIndex > 0 && (
                            <button
                              title={`Move to ${COLUMNS[colIndex - 1].label}`}
                              onClick={() => moveTask(task.id, COLUMNS[colIndex - 1].key)}
                            >
                              <ArrowLeft size={13} />
                            </button>
                          )}
                          <button
                            title="Focus on this task"
                            onClick={() => navigate("/focus", { state: { taskId: task.id } })}
                          >
                            <Play size={13} />
                          </button>
                          {colIndex < COLUMNS.length - 1 && (
                            <button
                              title={`Move to ${COLUMNS[colIndex + 1].label}`}
                              onClick={() => moveTask(task.id, COLUMNS[colIndex + 1].key)}
                            >
                              <ArrowRight size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default KanbanBoard;
