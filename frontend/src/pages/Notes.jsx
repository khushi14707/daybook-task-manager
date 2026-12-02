import { useCallback, useEffect, useRef, useState } from "react";
import {
  FileText,
  Plus,
  Pin,
  Archive,
  Trash2,
  Search,
  Link2,
} from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import RichTextEditor from "../components/RichTextEditor";
import API from "../services/api.jsx";

const NOTE_CATEGORIES = ["General", "Study", "Work", "Ideas", "Personal"];

function Notes() {
  const [notes, setNotes] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showArchived, setShowArchived] = useState(false);

  const [activeNote, setActiveNote] = useState(null);
  const [autosaveStatus, setAutosaveStatus] = useState("");
  const autosaveTimerRef = useRef(null);

  const loadAll = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("archived", showArchived ? "1" : "0");
      if (categoryFilter !== "All") params.set("category", categoryFilter);
      if (search.trim()) params.set("q", search.trim());

      const [notesRes, tasksRes, goalsRes] = await Promise.all([
        API.get(`/notes?${params.toString()}`),
        API.get("/tasks"),
        API.get("/goals"),
      ]);
      setNotes(notesRes.data || []);
      setTasks(tasksRes.data || []);
      setGoals(goalsRes.data || []);
    } catch (err) {
      console.error("Failed loading notes:", err);
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, showArchived]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const createNote = async () => {
    try {
      const res = await API.post("/notes", {
        title: "Untitled Note",
        contentHtml: "",
        category: "General",
        tags: [],
      });
      toast.success("New note created");
      await loadAll();
      setActiveNote({
        ...res.data,
        tagsInput: (res.data.tags || []).join(", "),
      });
    } catch {
      toast.error("Failed to create note");
    }
  };

  const selectNote = (note) => {
    setAutosaveStatus("");
    setActiveNote({
      ...note,
      tagsInput: (note.tags || []).join(", "),
    });
  };

  const persistActiveNote = async (nextNote) => {
    if (!nextNote?.id) return;
    setAutosaveStatus("Saving...");
    try {
      await API.put(`/notes/${nextNote.id}`, {
        title: nextNote.title,
        contentHtml: nextNote.content_html,
        category: nextNote.category,
        tags: nextNote.tagsInput,
        taskId: nextNote.task_id || null,
        goalId: nextNote.goal_id || null,
      });
      setAutosaveStatus("Saved");
      loadAll();
    } catch {
      setAutosaveStatus("Save failed");
    }
  };

  const handleFieldChange = (patch) => {
    setActiveNote((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      setAutosaveStatus("Typing...");
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => persistActiveNote(updated), 700);
      return updated;
    });
  };

  const togglePin = async (note) => {
    try {
      await API.put(`/notes/${note.id}`, { pinned: !note.pinned });
      loadAll();
      if (activeNote?.id === note.id) {
        setActiveNote((prev) => ({ ...prev, pinned: note.pinned ? 0 : 1 }));
      }
    } catch {
      toast.error("Failed to update pin");
    }
  };

  const toggleArchive = async (note) => {
    try {
      await API.put(`/notes/${note.id}`, { archived: !note.archived });
      toast.success(note.archived ? "Note unarchived" : "Note archived");
      if (activeNote?.id === note.id) setActiveNote(null);
      loadAll();
    } catch {
      toast.error("Failed to archive note");
    }
  };

  const deleteNote = async (id) => {
    if (!window.confirm("Delete this note permanently?")) return;
    try {
      await API.delete(`/notes/${id}`);
      toast.success("Note deleted");
      if (activeNote?.id === id) setActiveNote(null);
      loadAll();
    } catch {
      toast.error("Failed to delete note");
    }
  };

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <FileText size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              Personal Knowledge Base
            </div>
            <h2>Notes Hub</h2>
          </div>

          <div className="content-actions">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="toolbar-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="All">All Categories</option>
              {NOTE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              className={`btn-ghost-light ${showArchived ? "active" : ""}`}
              onClick={() => setShowArchived((s) => !s)}
            >
              <Archive size={15} /> {showArchived ? "Active Notes" : "Archived"}
            </button>
            <button className="btn-primary" onClick={createNote}>
              <Plus size={15} /> New Note
            </button>
          </div>
        </div>
      </div>

      <div className="notes-layout">
        <div className="notes-list-col">
          {loading ? (
            <p className="mytasks-empty">Loading notes...</p>
          ) : notes.length === 0 ? (
            <div className="empty-state light">
              <h3>No notes here</h3>
              <p>Create a note and connect it to tasks or goals.</p>
            </div>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                onClick={() => selectNote(n)}
                className={`note-list-card ${activeNote?.id === n.id ? "active" : ""}`}
              >
                <div className="note-list-head">
                  <strong>{n.title}</strong>
                  <div style={{ display: "flex", gap: 4 }} onClick={(e) => e.stopPropagation()}>
                    <button
                      className={`mytasks-icon-btn ${n.pinned ? "pinned" : ""}`}
                      onClick={() => togglePin(n)}
                      title={n.pinned ? "Unpin" : "Pin"}
                    >
                      <Pin size={14} />
                    </button>
                    <button
                      className="mytasks-icon-btn"
                      onClick={() => toggleArchive(n)}
                      title={n.archived ? "Unarchive" : "Archive"}
                    >
                      <Archive size={14} />
                    </button>
                    <button
                      className="mytasks-icon-btn danger"
                      onClick={() => deleteNote(n.id)}
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="note-meta-chips">
                  <span className="meta-chip">{n.category}</span>
                  {(n.tags || []).map((tg) => (
                    <span key={tg} className="tag-chip">
                      #{tg}
                    </span>
                  ))}
                </div>
                {(n.taskTitle || n.goalTitle) && (
                  <div className="note-link-line">
                    <Link2 size={12} />
                    <span>
                      {n.taskTitle ? `Task: ${n.taskTitle}` : ""}{" "}
                      {n.goalTitle ? `Goal: ${n.goalTitle}` : ""}
                    </span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="chart-card light notes-editor-col">
          {!activeNote ? (
            <div className="mytasks-empty" style={{ padding: 60 }}>
              Select a note on the left or click &quot;+ New Note&quot; to start writing (with automatic autosave).
            </div>
          ) : (
            <div className="note-editor-body">
              <div className="note-editor-top">
                <input
                  type="text"
                  className="note-title-input"
                  value={activeNote.title}
                  onChange={(e) => handleFieldChange({ title: e.target.value })}
                />
                <span className="autosave-pill">{autosaveStatus || "Autosave On"}</span>
              </div>

              <div className="form-row">
                <select
                  value={activeNote.category}
                  onChange={(e) => handleFieldChange({ category: e.target.value })}
                >
                  {NOTE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Tags (comma-separated)"
                  value={activeNote.tagsInput || ""}
                  onChange={(e) => handleFieldChange({ tagsInput: e.target.value })}
                />
              </div>

              <div className="form-row">
                <select
                  value={activeNote.task_id || ""}
                  onChange={(e) =>
                    handleFieldChange({ task_id: e.target.value ? Number(e.target.value) : null })
                  }
                >
                  <option value="">Link to Task (Optional)</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      Task: {t.title}
                    </option>
                  ))}
                </select>
                <select
                  value={activeNote.goal_id || ""}
                  onChange={(e) =>
                    handleFieldChange({ goal_id: e.target.value ? Number(e.target.value) : null })
                  }
                >
                  <option value="">Link to Goal (Optional)</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      Goal: {g.title}
                    </option>
                  ))}
                </select>
              </div>

              <RichTextEditor
                value={activeNote.content_html}
                onChange={(html) => handleFieldChange({ content_html: html })}
                placeholder="Write rich formatted notes..."
                minHeight={280}
              />
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

export default Notes;
