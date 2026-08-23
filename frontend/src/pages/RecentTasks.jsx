import { useState, useEffect, useCallback, useMemo } from "react";
import AppLayout from "../components/AppLayout";
import TaskTable from "../components/TaskTable";
import API from "../services/api.jsx";
import { useAuth } from "../context/AuthContext";

const RecentTasks = () => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get("/tasks");
      setTasks(res.data);
    } catch (err) {
      console.error("Error fetching tasks:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const recent = useMemo(
    () => [...tasks].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")).slice(0, 5),
    [tasks]
  );

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <div className="greeting-name">{user?.name}</div>
          <h2>Recent tasks</h2>
        </div>
      </div>

      {loading ? (
        <p style={{ color: "#6b7280", textAlign: "center", padding: 40 }}>Loading...</p>
      ) : (
        <TaskTable tasks={recent} fetchTasks={fetchTasks} mode="active" />
      )}
    </AppLayout>
  );
};

export default RecentTasks;