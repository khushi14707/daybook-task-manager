import { Fragment, useState } from "react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import SubtaskList from "./SubtaskList";

function TaskTable({ tasks, fetchTasks }) {
  const [expandedId, setExpandedId] = useState(null);

  const deleteTask = async (id) => {
    const confirmDelete = window.confirm("Are you sure you want to delete this task?");
    if (!confirmDelete) return;

    try {
      await API.delete(`/tasks/${id}`);
      toast.success("Task deleted");
      fetchTasks();
    } catch (error) {
      toast.error("Unable to delete task");
    }
  };

  const toggleStatus = async (task) => {
    try {
      await API.put(`/tasks/${task.id}`, {
        status: task.status === "Completed" ? "Pending" : "Completed",
      });
      fetchTasks();
    } catch (error) {
      toast.error("Unable to update task");
    }
  };

  const isOverdue = (task) => {
    if (!task.dueDate || task.status === "Completed") return false;
    const today = new Date().toISOString().slice(0, 10);
    return task.dueDate < today;
  };

  if (tasks.length === 0) {
    return (
      <div className="empty-state light">
        <h3>No tasks yet</h3>
        <p>Add your first task to get started.</p>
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
            const overdue = isOverdue(task);
            const expanded = expandedId === task.id;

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
                    <span className={`pill ${overdue ? "overdue" : task.status.toLowerCase()}`}>
                      {overdue ? "Overdue" : task.status}
                    </span>
                  </td>
                  <td>{task.dueDate || "—"}</td>
                  <td>
                    <div className="table-actions" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => toggleStatus(task)}>
                        {task.status === "Completed" ? "Undo" : "Done"}
                      </button>
                      <button onClick={() => deleteTask(task.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
                {expanded && (
                  <tr className="subtask-expand-row">
                    <td colSpan={6}>
                      {task.description && (
                        <p className="expand-description">{task.description}</p>
                      )}
                      <SubtaskList taskId={task.id} />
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