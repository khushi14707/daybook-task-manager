import { useState, useEffect, useCallback } from "react";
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

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <div className="greeting-name">{user?.name}</div>
          <h2>Trash</h2>
        </div>
      </div>

      {loading ? (
        <p style={{ color: "#6b7280", textAlign: "center", padding: 40 }}>Loading...</p>
      ) : (
        <TaskTable tasks={tasks} fetchTasks={fetchTrash} mode="trash" />
      )}
    </AppLayout>
  );
};

export default Trash;