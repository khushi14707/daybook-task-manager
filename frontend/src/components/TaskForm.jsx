import { useState } from "react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";

function TaskForm({ fetchTasks }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [category, setCategory] = useState("General");
  const [submitting, setSubmitting] = useState(false);

  const submitHandler = async (e) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Please enter a task title");
      return;
    }
    if (title.trim().length > 100) {
      toast.error("Title should be under 100 characters");
      return;
    }

    setSubmitting(true);
    try {
      await API.post("/tasks", {
        title: title.trim(),
        description,
        priority,
        dueDate,
        category,
      });

      setTitle("");
      setDescription("");
      setPriority("Medium");
      setDueDate("");
      setCategory("General");

      toast.success("Task added");
      fetchTasks();
    } catch (error) {
      console.error("Error adding task:", error);
      toast.error(error.response?.data?.message || "Unable to add task");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="task-form" onSubmit={submitHandler}>
      <input
        type="text"
        placeholder="Enter task title..."
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      <textarea
        placeholder="Enter task description..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="form-row">
        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="Low">Low Priority</option>
          <option value="Medium">Medium Priority</option>
          <option value="High">High Priority</option>
        </select>

        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="General">General</option>
          <option value="Work">Work</option>
          <option value="Personal">Personal</option>
          <option value="Study">Study</option>
          <option value="Health">Health</option>
        </select>

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </div>

      <button type="submit" className="add-btn" disabled={submitting}>
        {submitting ? "Adding..." : "+ Add Task"}
      </button>
    </form>
  );
}

export default TaskForm;