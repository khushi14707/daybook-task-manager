import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import { CATEGORIES, PRIORITIES, RECURRENCES, STATUSES } from "../utils/taskUtils";

function TaskForm({ fetchTasks, initialDueDate = "", goals = [] }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [status, setStatus] = useState("Pending");
  const [dueDate, setDueDate] = useState(initialDueDate);
  const [category, setCategory] = useState("General");
  const [tags, setTags] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [recurrence, setRecurrence] = useState("None");
  const [goalId, setGoalId] = useState("");
  const [goalList, setGoalList] = useState(goals);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (goals.length > 0) return;
    API.get("/goals")
      .then((res) => setGoalList(res.data || []))
      .catch(() => {});
  }, [goals.length]);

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
        status,
        dueDate,
        category,
        tags,
        estimatedMinutes: Number(estimatedMinutes) || 30,
        recurrence,
        goalId: goalId ? Number(goalId) : null,
      });

      setTitle("");
      setDescription("");
      setPriority("Medium");
      setStatus("Pending");
      setDueDate("");
      setCategory("General");
      setTags("");
      setEstimatedMinutes(30);
      setRecurrence("None");
      setGoalId("");

      toast.success("Task added");
      fetchTasks();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch (error) {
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
        placeholder="Enter task description, notes, or checklist context..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="form-row">
        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p} Priority
            </option>
          ))}
        </select>

        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          title="Due Date"
        />
      </div>

      <div className="form-row">
        <input
          type="text"
          placeholder="Tags (comma-separated, e.g. react, viva)"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
        />
        <input
          type="number"
          min={5}
          max={480}
          step={5}
          value={estimatedMinutes}
          onChange={(e) => setEstimatedMinutes(e.target.value)}
          title="Estimated minutes"
        />
        <select value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
          {RECURRENCES.map((r) => (
            <option key={r} value={r}>
              Repeat: {r}
            </option>
          ))}
        </select>
        <select value={goalId} onChange={(e) => setGoalId(e.target.value)} title="Link to Goal">
          <option value="">No Linked Goal</option>
          {goalList.map((g) => (
            <option key={g.id} value={g.id}>
              Goal: {g.title}
            </option>
          ))}
        </select>
      </div>

      <button type="submit" className="add-btn" disabled={submitting}>
        {submitting ? "Adding..." : "+ Create Task"}
      </button>
    </form>
  );
}

export default TaskForm;
