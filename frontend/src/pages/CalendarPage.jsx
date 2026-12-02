import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalIcon,
  MapPin,
  Clock,
  AlertTriangle,
  Pencil,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";
import { getLocalDateStr, isOverdue } from "../utils/taskUtils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 07:00 to 22:00
const EVENT_CATEGORIES = ["Meeting", "Academic", "Personal", "Workshop", "Health", "Deadline"];

const formatHour = (h) => `${String(h).padStart(2, "0")}:00`;

const addDaysStr = (dateStr, delta) => {
  const dt = new Date(`${dateStr}T00:00:00`);
  dt.setDate(dt.getDate() + delta);
  return getLocalDateStr(dt);
};

function CalendarPage() {
  const todayStr = getLocalDateStr();
  const [view, setView] = useState("month"); // day | week | month
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [cursorMonth, setCursorMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  const [schedule, setSchedule] = useState({
    events: [],
    tasks: [],
    upcomingEvents: [],
    upcomingDeadlines: [],
    conflictsByDate: {},
  });
  const [loading, setLoading] = useState(true);

  // Event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [eventForm, setEventForm] = useState({
    title: "",
    description: "",
    startDate: todayStr,
    endDate: todayStr,
    startTime: "10:00",
    endTime: "11:00",
    location: "",
    category: "Meeting",
    reminderMinutes: 30,
  });

  const fetchSchedule = useCallback(async () => {
    try {
      const res = await API.get("/events/schedule");
      setSchedule(res.data);
    } catch (err) {
      console.error("Schedule load error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedule();
    const sync = () => fetchSchedule();
    window.addEventListener("tasks-updated", sync);
    return () => window.removeEventListener("tasks-updated", sync);
  }, [fetchSchedule]);

  const openNewEventModal = (date = selectedDate, startTime = "10:00") => {
    const hourNum = Number(startTime.split(":")[0]);
    const endTime = formatHour(Math.min(23, hourNum + 1));
    setEditingEventId(null);
    setEventForm({
      title: "",
      description: "",
      startDate: date,
      endDate: date,
      startTime,
      endTime,
      location: "",
      category: "Meeting",
      reminderMinutes: 30,
    });
    setEventModalOpen(true);
  };

  const openEditEvent = (ev) => {
    setEditingEventId(ev.id);
    setEventForm({
      title: ev.title,
      description: ev.description || "",
      startDate: ev.start_date,
      endDate: ev.end_date,
      startTime: ev.start_time,
      endTime: ev.end_time,
      location: ev.location || "",
      category: ev.category || "Meeting",
      reminderMinutes: ev.reminder_minutes ?? 30,
    });
    setEventModalOpen(true);
  };

  const saveEvent = async (e) => {
    e.preventDefault();
    if (!eventForm.title.trim()) {
      toast.error("Event title is required");
      return;
    }
    try {
      if (editingEventId) {
        await API.put(`/events/${editingEventId}`, eventForm);
        toast.success("Event updated");
      } else {
        await API.post("/events", eventForm);
        toast.success("Event created");
      }
      setEventModalOpen(false);
      fetchSchedule();
      window.dispatchEvent(new CustomEvent("notifications-updated"));
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save event");
    }
  };

  const deleteEvent = async (id) => {
    if (!window.confirm("Delete this event?")) return;
    try {
      await API.delete(`/events/${id}`);
      toast.success("Event deleted");
      fetchSchedule();
    } catch {
      toast.error("Failed to delete event");
    }
  };

  // Drag-and-drop task rescheduling onto calendar date or hourly slot
  const handleDropTaskOnDate = async (e, targetDate) => {
    e.preventDefault();
    const taskId = Number(e.dataTransfer.getData("text/plain"));
    if (!taskId) return;
    try {
      await API.put(`/tasks/${taskId}`, { dueDate: targetDate, scheduledDate: targetDate });
      toast.success(`Rescheduled task to ${targetDate}`);
      fetchSchedule();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Could not reschedule task");
    }
  };

  const handleDropTaskOnHour = async (e, dateStr, hour) => {
    e.preventDefault();
    const taskId = Number(e.dataTransfer.getData("text/plain"));
    if (!taskId) return;
    const startTime = formatHour(hour);
    const endTime = formatHour(Math.min(23, hour + 1));
    try {
      await API.post("/my-day/schedule", {
        taskId,
        date: dateStr,
        startTime,
        endTime,
      });
      toast.success(`Time-blocked at ${startTime} on ${dateStr}`);
      fetchSchedule();
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch (err) {
      if (err.response?.status === 409) {
        toast.error(err.response.data.message);
      } else {
        toast.error("Could not schedule time block");
      }
    }
  };

  // Month cells
  const year = cursorMonth.getFullYear();
  const month = cursorMonth.getMonth();
  const monthLabel = cursorMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const monthCells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const grid = [];
    for (let i = 0; i < firstDay; i++) grid.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({
        day: d,
        dateStr: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      });
    }
    return grid;
  }, [year, month]);

  // Week days around selectedDate
  const weekDates = useMemo(() => {
    const dt = new Date(`${selectedDate}T00:00:00`);
    const dayOfWeek = dt.getDay();
    const sunday = addDaysStr(selectedDate, -dayOfWeek);
    return Array.from({ length: 7 }, (_, i) => addDaysStr(sunday, i));
  }, [selectedDate]);

  const unscheduledTasks = schedule.tasks.filter((t) => t.status !== "Completed").slice(0, 12);
  const selectedDayConflicts = schedule.conflictsByDate?.[selectedDate] || [];

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <div className="greeting-name">Smart Scheduling & Events</div>
          <h2>Calendar & Time Blocking</h2>
        </div>

        <div className="content-actions">
          <div className="view-switcher">
            <button className={view === "day" ? "active" : ""} onClick={() => setView("day")}>
              Day
            </button>
            <button className={view === "week" ? "active" : ""} onClick={() => setView("week")}>
              Week
            </button>
            <button className={view === "month" ? "active" : ""} onClick={() => setView("month")}>
              Month
            </button>
          </div>
          <button className="btn-primary" onClick={() => openNewEventModal(selectedDate)}>
            <Plus size={15} /> New Event
          </button>
        </div>
      </div>

      {selectedDayConflicts.length > 0 && (
        <div className="conflict-banner">
          <AlertTriangle size={16} />
          <span>
            Scheduling conflict on {selectedDate}: {selectedDayConflicts[0].a} overlaps with{" "}
            {selectedDayConflicts[0].b} ({selectedDayConflicts[0].window})
          </span>
        </div>
      )}

      <div className="calendar-layout">
        <div className="calendar-card">
          <div className="calendar-header">
            <h4>
              {view === "month"
                ? monthLabel
                : view === "week"
                ? `Week of ${weekDates[0]}`
                : `Daily Timeline — ${selectedDate}`}
            </h4>
            <div className="calendar-nav">
              <button
                className="btn-inline-subtle"
                onClick={() => {
                  const n = new Date();
                  setCursorMonth(new Date(n.getFullYear(), n.getMonth(), 1));
                  setSelectedDate(todayStr);
                }}
              >
                Today
              </button>
              <button
                className="calendar-arrow"
                onClick={() => {
                  if (view === "month") setCursorMonth(new Date(year, month - 1, 1));
                  else if (view === "week") setSelectedDate(addDaysStr(selectedDate, -7));
                  else setSelectedDate(addDaysStr(selectedDate, -1));
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="calendar-arrow"
                onClick={() => {
                  if (view === "month") setCursorMonth(new Date(year, month + 1, 1));
                  else if (view === "week") setSelectedDate(addDaysStr(selectedDate, 7));
                  else setSelectedDate(addDaysStr(selectedDate, 1));
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {loading ? (
            <p className="mytasks-empty">Loading calendar...</p>
          ) : view === "month" ? (
            <>
              <div className="calendar-weekdays">
                {WEEKDAYS.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
              <div className="calendar-grid">
                {monthCells.map((cell, idx) => {
                  if (!cell) return <div key={`e-${idx}`} className="calendar-cell empty" />;
                  const dayEvents = schedule.events.filter(
                    (ev) => ev.start_date <= cell.dateStr && ev.end_date >= cell.dateStr
                  );
                  const dayTasks = schedule.tasks.filter(
                    (t) => (t.scheduledDate || t.dueDate) === cell.dateStr
                  );
                  const hasConflict = Boolean(schedule.conflictsByDate?.[cell.dateStr]?.length);

                  return (
                    <div
                      key={cell.dateStr}
                      onClick={() => setSelectedDate(cell.dateStr)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDropTaskOnDate(e, cell.dateStr)}
                      className={`calendar-cell ${cell.dateStr === todayStr ? "today" : ""} ${
                        cell.dateStr === selectedDate ? "selected" : ""
                      }`}
                    >
                      <div className="calendar-day-head">
                        <span className="calendar-day-num">{cell.day}</span>
                        {hasConflict && <span className="conflict-dot" title="Schedule conflict" />}
                      </div>
                      <div className="calendar-dots">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div key={`ev-${ev.id}`} className="calendar-chip event">
                            {ev.start_time} {ev.title}
                          </div>
                        ))}
                        {dayTasks.slice(0, 2).map((t) => (
                          <div
                            key={`tk-${t.id}`}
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
                        {dayEvents.length + dayTasks.length > 4 && (
                          <span className="calendar-more">
                            +{dayEvents.length + dayTasks.length - 4} more
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : view === "week" ? (
            <div className="week-grid">
              {weekDates.map((dStr) => {
                const dayEvents = schedule.events.filter(
                  (ev) => ev.start_date <= dStr && ev.end_date >= dStr
                );
                const dayTasks = schedule.tasks.filter((t) => (t.scheduledDate || t.dueDate) === dStr);
                const label = new Date(`${dStr}T00:00:00`).toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                });
                return (
                  <div
                    key={dStr}
                    className={`week-col ${dStr === todayStr ? "today" : ""} ${
                      dStr === selectedDate ? "selected" : ""
                    }`}
                    onClick={() => setSelectedDate(dStr)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropTaskOnDate(e, dStr)}
                  >
                    <div className="week-col-head">{label}</div>
                    <div className="week-col-items">
                      {dayEvents.map((ev) => (
                        <div key={`ev-${ev.id}`} className="calendar-chip event">
                          {ev.start_time} {ev.title}
                        </div>
                      ))}
                      {dayTasks.map((t) => (
                        <div
                          key={`tk-${t.id}`}
                          className={`calendar-chip ${t.status === "Completed" ? "done" : t.priority.toLowerCase()}`}
                        >
                          {t.scheduledStart ? `${t.scheduledStart} ` : ""}
                          {t.title}
                        </div>
                      ))}
                      {dayEvents.length === 0 && dayTasks.length === 0 && (
                        <span className="muted-sm">Drop task here</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="hourly-timeline">
              {HOURS.map((hr) => {
                const hStr = formatHour(hr);
                const slotEvents = schedule.events.filter(
                  (ev) =>
                    ev.start_date <= selectedDate &&
                    ev.end_date >= selectedDate &&
                    Number(ev.start_time.split(":")[0]) === hr
                );
                const slotTasks = schedule.tasks.filter(
                  (t) =>
                    t.scheduledDate === selectedDate &&
                    t.scheduledStart &&
                    Number(t.scheduledStart.split(":")[0]) === hr
                );
                return (
                  <div
                    key={hr}
                    className="hourly-row"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropTaskOnHour(e, selectedDate, hr)}
                  >
                    <div className="hourly-label">{hStr}</div>
                    <div className="hourly-slot">
                      {slotEvents.map((ev) => (
                        <div key={`ev-${ev.id}`} className="timeline-block event" onClick={() => openEditEvent(ev)}>
                          <strong>{ev.title}</strong>
                          <span>
                            {ev.start_time}–{ev.end_time}
                            {ev.location ? ` · ${ev.location}` : ""}
                          </span>
                        </div>
                      ))}
                      {slotTasks.map((t) => (
                        <div key={`tk-${t.id}`} className="timeline-block task">
                          <strong>{t.title}</strong>
                          <span>
                            {t.scheduledStart}–{t.scheduledEnd} · {t.priority}
                          </span>
                        </div>
                      ))}
                      {slotEvents.length === 0 && slotTasks.length === 0 && (
                        <button
                          className="hourly-empty-btn"
                          onClick={() => openNewEventModal(selectedDate, hStr)}
                        >
                          + Add event or drop task
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="calendar-sidebar-stack">
          <div className="calendar-agenda-card">
            <div className="agenda-header">
              <div>
                <div className="agenda-label">Drag onto Calendar to Time-Block</div>
                <h4>Backlog Tasks</h4>
              </div>
            </div>
            <div className="draggable-backlog">
              {unscheduledTasks.length === 0 ? (
                <p className="muted-sm">No pending tasks.</p>
              ) : (
                unscheduledTasks.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", String(t.id))}
                    className="backlog-chip"
                  >
                    <span>{t.title}</span>
                    <span className={`pill ${t.priority.toLowerCase()}`}>{t.priority}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="calendar-agenda-card">
            <div className="agenda-header">
              <div>
                <div className="agenda-label">Events</div>
                <h4>Upcoming Schedule</h4>
              </div>
              <button className="btn-primary btn-sm" onClick={() => openNewEventModal(selectedDate)}>
                <Plus size={14} /> Event
              </button>
            </div>
            {schedule.upcomingEvents.length === 0 ? (
              <p className="muted-sm">No upcoming events scheduled.</p>
            ) : (
              <div className="agenda-list">
                {schedule.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="event-card-mini">
                    <div className="event-card-top">
                      <strong>{ev.title}</strong>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button className="mytasks-icon-btn" onClick={() => openEditEvent(ev)}>
                          <Pencil size={13} />
                        </button>
                        <button className="mytasks-icon-btn danger" onClick={() => deleteEvent(ev.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="event-meta-row">
                      <span>
                        <CalIcon size={12} /> {ev.start_date}
                      </span>
                      <span>
                        <Clock size={12} /> {ev.start_time}–{ev.end_time}
                      </span>
                      {ev.location && (
                        <span>
                          <MapPin size={12} /> {ev.location}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {eventModalOpen && (
        <div className="cmd-backdrop" onClick={() => setEventModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{editingEventId ? "Edit Event" : "Create Event"}</h3>
            <form onSubmit={saveEvent} className="modal-form">
              <label className="field-label">Title</label>
              <input
                type="text"
                value={eventForm.title}
                onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                placeholder="e.g. Project Review Meeting"
              />
              <label className="field-label">Description</label>
              <textarea
                value={eventForm.description}
                onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                placeholder="Agenda or meeting notes..."
              />
              <div className="form-row">
                <div>
                  <label className="field-label">Start Date</label>
                  <input
                    type="date"
                    value={eventForm.startDate}
                    onChange={(e) => setEventForm({ ...eventForm, startDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">End Date</label>
                  <input
                    type="date"
                    value={eventForm.endDate}
                    onChange={(e) => setEventForm({ ...eventForm, endDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row">
                <div>
                  <label className="field-label">Start Time</label>
                  <input
                    type="time"
                    value={eventForm.startTime}
                    onChange={(e) => setEventForm({ ...eventForm, startTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">End Time</label>
                  <input
                    type="time"
                    value={eventForm.endTime}
                    onChange={(e) => setEventForm({ ...eventForm, endTime: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row">
                <div>
                  <label className="field-label">Location</label>
                  <input
                    type="text"
                    value={eventForm.location}
                    onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                    placeholder="Room / Zoom link"
                  />
                </div>
                <div>
                  <label className="field-label">Category</label>
                  <select
                    value={eventForm.category}
                    onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="edit-form-actions">
                <button type="submit" className="btn-primary">
                  {editingEventId ? "Update Event" : "Save Event"}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setEventModalOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export default CalendarPage;
