import { Fragment, useState } from "react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import SubtaskList from "./SubtaskList";
import { isOverdue } from "../utils/taskUtils";

function TaskTable({ tasks, fetchTasks, mode = "active" }) {
  const [expandedId, setExpandedId] = useState(null);

  const notifySync = () => window.dispatchEvent(new CustomEvent("tasks-updated"));

  const deleteTask = async (id) => {
    const confirmDelete = window.confirm("Move this task to trash?");
    if (!confirmDelete) return;

    try {
      await API.delete(`/tasks/${id}`);
      toast.success("Task moved to trash");
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Unable to delete task");
    }
  };

  const restoreTask = async (id) => {
    try {
      await API.put(`/tasks/${id}/restore`);
      toast.success("Task restored");
      fetchTasks();
      notifySync();
    } catch {
      toast.error("Unable to restore task");
    }
  };

  const permanentDeleteTask = async (id) => {
    if (!window.confirm("Permanently delete this task? This cannot be undone.")) return;
    try {
      await API.delete(`/tasks/${id}/permanent`);
      toast.success("Task permanently deleted");
      fetchTasks();
    } catch {
      toast.error("Unable to permanently delete task");
    }
  };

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

  if (tasks.length === 0) {
    return (
      <div className="empty-state light">
        <h3>{mode === "trash" ? "Trash is empty" : "No tasks yet"}</h3>
        <p>
          {mode === "trash"
            ? "Deleted tasks will appear here for recovery."
            : "Add your first task to get started."}
        </p>
      </div>
    );
  }

  return (
    <div className="task-table-wrap">
      <table className="task-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Category</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Due date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const overdue = mode === "active" && isOverdue(task);
            const expanded = expandedId === task.id;
            const statusClass = task.status.toLowerCase().replace(/\s+/g, "-");

            return (
              <Fragment key={task.id}>
                <tr
                  className={`task-row ${task.status === "Completed" ? "completed-row" : ""}`}
                  onClick={() => setExpandedId(expanded ? null : task.id)}
                >
                  <td>{task.title}</td>
                  <td>{task.category || "General"}</td>
                  <td>
                    <span className={`pill ${task.priority.toLowerCase()}`}>{task.priority}</span>
                  </td>
                  <td>
                    <span className={`pill ${overdue ? "overdue" : statusClass}`}>
                      {overdue ? "Overdue" : task.status}
                    </span>
                  </td>
                  <td>{task.dueDate || "—"}</td>
                  <td>
                    <div className="table-actions" onClick={(e) => e.stopPropagation()}>
                      {mode === "trash" ? (
                        <>
                          <button className="restore-btn" onClick={() => restoreTask(task.id)}>
                            Restore
                          </button>
                          <button
                            className="danger-btn"
                            onClick={() => permanentDeleteTask(task.id)}
                          >
                            Delete Forever
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => toggleStatus(task)}>
                            {task.status === "Completed" ? "Undo" : "Done"}
                          </button>
                          <button className="danger-btn" onClick={() => deleteTask(task.id)}>
                            Trash
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
                {expanded && (
                  <tr className="subtask-expand-row">
                    <td colSpan={6}>
                      {task.description && (
                        <p className="expand-description">{task.description}</p>
                      )}
                      {mode === "active" && (
                        <SubtaskList taskId={task.id} onChanged={fetchTasks} />
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default TaskTable;
