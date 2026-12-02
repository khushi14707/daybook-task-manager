import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import API from "../services/api.jsx";
import { getLocalDateStr, isOverdue } from "../utils/taskUtils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function CalendarView({ tasks, fetchTasks, onQuickAddForDate }) {
  const todayStr = getLocalDateStr();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const cells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const grid = [];

    for (let i = 0; i < firstDay; i++) {
      grid.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, "0");
      const dStr = String(d).padStart(2, "0");
      grid.push({ day: d, dateStr: `${year}-${mStr}-${dStr}` });
    }
    return grid;
  }, [year, month]);

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      if (!t.dueDate) continue;
      if (!map[t.dueDate]) map[t.dueDate] = [];
      map[t.dueDate].push(t);
    }
    return map;
  }, [tasks]);

  const selectedTasks = tasksByDate[selectedDate] || [];

  const toggleTask = async (task) => {
    try {
      await API.put(`/tasks/${task.id}`, {
        status: task.status === "Completed" ? "Pending" : "Completed",
      });
      fetchTasks();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Unable to update task");
    }
  };

  return (
    <div className="calendar-layout">
      <div className="calendar-card">
        <div className="calendar-header">
          <h4>{monthLabel}</h4>
          <div className="calendar-nav">
            <button
              className="btn-inline-subtle"
              onClick={() => {
                const now = new Date();
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDate(todayStr);
              }}
            >
              Today
            </button>
            <button
              className="calendar-arrow"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="calendar-arrow"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="calendar-weekdays">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        <div className="calendar-grid">
          {cells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="calendar-cell empty" />;
            const dayTasks = tasksByDate[cell.dateStr] || [];
            const isToday = cell.dateStr === todayStr;
            const isSelected = cell.dateStr === selectedDate;

            return (
              <div
                key={cell.dateStr}
                onClick={() => setSelectedDate(cell.dateStr)}
                className={`calendar-cell ${isToday ? "today" : ""} ${
                  isSelected ? "selected" : ""
                }`}
              >
                <span className="calendar-day-num">{cell.day}</span>
                <div className="calendar-dots">
                  {dayTasks.slice(0, 3).map((t) => (
                    <div
                      key={t.id}
                      className={`calendar-chip ${
                        t.status === "Completed"
                          ? "done"
                          : isOverdue(t)
                          ? "overdue"
                          : t.priority.toLowerCase()
                      }`}
                    >
                      {t.title}
                    </div>
                  ))}
                  {dayTasks.length > 3 && (
                    <span className="calendar-more">+{dayTasks.length - 3} more</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="calendar-agenda-card">
        <div className="agenda-header">
          <div>
            <div className="agenda-label">Schedule for</div>
            <h4>{selectedDate}</h4>
          </div>
          <button
            className="btn-primary btn-sm"
            onClick={() => onQuickAddForDate?.(selectedDate)}
          >
            <Plus size={14} /> Add
          </button>
        </div>

        {selectedTasks.length === 0 ? (
          <p className="mytasks-empty">No tasks scheduled for {selectedDate}.</p>
        ) : (
          <div className="agenda-list">
            {selectedTasks.map((t) => (
              <div key={t.id} className="agenda-item">
                <button
                  className={`agenda-check ${t.status === "Completed" ? "done" : ""}`}
                  onClick={() => toggleTask(t)}
                  title="Toggle complete"
                >
                  <CheckCircle2 size={16} />
                </button>
                <div className="agenda-info">
                  <div className={`agenda-title ${t.status === "Completed" ? "done" : ""}`}>
                    {t.title}
                  </div>
                  <div className="agenda-meta">
                    <span className={`pill ${t.priority.toLowerCase()}`}>{t.priority}</span>
                    <span>{t.category}</span>
                    <span>{t.estimatedMinutes || 30}m</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default CalendarView;
