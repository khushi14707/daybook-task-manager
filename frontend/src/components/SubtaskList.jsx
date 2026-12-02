import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";

function SubtaskList({ taskId, onChanged }) {
  const [subtasks, setSubtasks] = useState([]);
  const [newTitle, setNewTitle] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchSubtasks = async () => {
    try {
      const res = await API.get(`/tasks/${taskId}/subtasks`);
      setSubtasks(res.data);
    } catch (err) {
      console.error("Error fetching subtasks:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubtasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  const addSubtask = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      await API.post(`/tasks/${taskId}/subtasks`, { title: newTitle.trim() });
      setNewTitle("");
      await fetchSubtasks();
      onChanged?.();
    } catch {
      toast.error("Unable to add subtask");
    }
  };

  const toggleSubtask = async (subtask) => {
    try {
      await API.put(`/tasks/${taskId}/subtasks/${subtask.id}`, {
        completed: !subtask.completed,
      });
      await fetchSubtasks();
      onChanged?.();
    } catch {
      toast.error("Unable to update subtask");
    }
  };

  const deleteSubtask = async (id) => {
    try {
      await API.delete(`/tasks/${taskId}/subtasks/${id}`);
      await fetchSubtasks();
      onChanged?.();
    } catch {
      toast.error("Unable to delete subtask");
    }
  };

  if (loading) return <p className="subtask-loading">Loading subtasks...</p>;

  return (
    <div className="subtask-list">
      {subtasks.map((s) => (
        <div key={s.id} className="subtask-row">
          <label>
            <input
              type="checkbox"
              checked={!!s.completed}
              onChange={() => toggleSubtask(s)}
            />
            <span className={s.completed ? "subtask-done" : ""}>{s.title}</span>
          </label>
          <button onClick={() => deleteSubtask(s.id)}>✕</button>
        </div>
      ))}

      <form onSubmit={addSubtask} className="subtask-add-form">
        <input
          type="text"
          placeholder="Add a subtask..."
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>
    </div>
  );
}

export default SubtaskList;
