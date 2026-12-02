import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import { Trash2 } from "lucide-react";
import AppLayout from "../components/AppLayout";
import TaskTable from "../components/TaskTable";
import API from "../services/api.jsx";
import { useAuth } from "../context/AuthContext";

const Trash = () => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchTrash = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get("/tasks/trash");
      setTasks(res.data);
    } catch (err) {
      console.error("Error fetching trash:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTrash();
  }, [fetchTrash]);

  const handleEmptyTrash = async () => {
    if (tasks.length === 0) return;
    if (!window.confirm(`Permanently delete all ${tasks.length} task(s) in Trash?`)) return;
    try {
      await API.delete("/tasks/trash/empty");
      toast.success("Trash emptied");
      fetchTrash();
    } catch {
      toast.error("Failed to empty trash");
    }
  };

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <div className="greeting-name">{user?.name}</div>
          <h2>Trash & Recovery</h2>
        </div>
        {tasks.length > 0 && (
          <button className="btn-danger-outline" onClick={handleEmptyTrash}>
            <Trash2 size={15} /> Empty Trash
          </button>
        )}
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)", textAlign: "center", padding: 40 }}>Loading...</p>
      ) : (
        <TaskTable tasks={tasks} fetchTasks={fetchTrash} mode="trash" />
      )}
    </AppLayout>
  );
};

export default Trash;
