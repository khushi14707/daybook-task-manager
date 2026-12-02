import { useCallback, useEffect, useState } from "react";
import { BookOpen, Search, Plus, Pencil, Trash2, Calendar } from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import RichTextEditor from "../components/RichTextEditor";
import API from "../services/api.jsx";
import { getLocalDateStr } from "../utils/taskUtils";

const MOODS = ["Motivated", "Happy", "Calm", "Focused", "Tired", "Stressed"];
const MOOD_EMOJI = {
  Motivated: "🚀",
  Happy: "😊",
  Calm: "🌿",
  Focused: "🎯",
  Tired: "😴",
  Stressed: "⚡",
};

function Journal() {
  const [entries, setEntries] = useState([]);
  const [dates, setDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [moodFilter, setMoodFilter] = useState("All");
  const [monthFilter, setMonthFilter] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [form, setForm] = useState({
    entryDate: getLocalDateStr(),
    title: "",
    contentHtml: "",
    mood: "Calm",
    achievements: "",
    learned: "",
    challenges: "",
    gratitude: "",
    reflection: "",
  });

  const loadJournal = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (moodFilter !== "All") params.set("mood", moodFilter);
      if (monthFilter) params.set("month", monthFilter);

      const [entriesRes, datesRes] = await Promise.all([
        API.get(`/journal?${params.toString()}`),
        API.get("/journal/dates"),
      ]);
      setEntries(entriesRes.data || []);
      setDates(datesRes.data || []);
    } catch (err) {
      console.error("Failed to load journal:", err);
    } finally {
      setLoading(false);
    }
  }, [search, moodFilter, monthFilter]);

  useEffect(() => {
    loadJournal();
  }, [loadJournal]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      entryDate: getLocalDateStr(),
      title: "",
      contentHtml: "",
      mood: "Calm",
      achievements: "",
      learned: "",
      challenges: "",
      gratitude: "",
      reflection: "",
    });
    setShowEditor(true);
  };

  const openEdit = (entry) => {
    setEditingId(entry.id);
    setForm({
      entryDate: entry.entry_date,
      title: entry.title || "",
      contentHtml: entry.content_html || "",
      mood: entry.mood || "Calm",
      achievements: entry.achievements || "",
      learned: entry.learned || "",
      challenges: entry.challenges || "",
      gratitude: entry.gratitude || "",
      reflection: entry.reflection || "",
    });
    setShowEditor(true);
  };

  const saveEntry = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await API.put(`/journal/${editingId}`, form);
        toast.success("Journal entry updated");
      } else {
        await API.post("/journal", form);
        toast.success("Journal entry saved");
      }
      setShowEditor(false);
      loadJournal();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save entry");
    }
  };

  const deleteEntry = async (id) => {
    if (!window.confirm("Delete this journal entry permanently?")) return;
    try {
      await API.delete(`/journal/${id}`);
      toast.success("Entry deleted");
      loadJournal();
    } catch {
      toast.error("Failed to delete entry");
    }
  };

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <BookOpen size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              Personal Space
            </div>
            <h2>Daybook / Digital Journal</h2>
          </div>

          <div className="content-actions">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search entries..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="toolbar-select"
              value={moodFilter}
              onChange={(e) => setMoodFilter(e.target.value)}
            >
              <option value="All">All Moods</option>
              {MOODS.map((m) => (
                <option key={m} value={m}>
                  {MOOD_EMOJI[m]} {m}
                </option>
              ))}
            </select>
            <input
              type="month"
              className="toolbar-select"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            />
            <button className="btn-primary" onClick={openNew}>
              <Plus size={15} /> Write Entry
            </button>
          </div>
        </div>
      </div>

      {showEditor && (
        <div className="chart-card light" style={{ marginBottom: 20 }}>
          <div className="card-head-row">
            <h4>{editingId ? "Edit Journal Entry" : "New Daybook Entry"}</h4>
            <button className="btn-ghost-light btn-sm" onClick={() => setShowEditor(false)}>
              Close
            </button>
          </div>

          <form onSubmit={saveEntry} className="journal-form">
            <div className="form-row">
              <div>
                <label className="field-label">Date</label>
                <input
                  type="date"
                  value={form.entryDate}
                  onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
                />
              </div>
              <div style={{ flex: 2 }}>
                <label className="field-label">Entry Title</label>
                <input
                  type="text"
                  placeholder="Give today a headline..."
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Mood</label>
                <select value={form.mood} onChange={(e) => setForm({ ...form, mood: e.target.value })}>
                  {MOODS.map((m) => (
                    <option key={m} value={m}>
                      {MOOD_EMOJI[m]} {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="field-label">Daily Diary</label>
              <RichTextEditor
                value={form.contentHtml}
                onChange={(html) => setForm({ ...form, contentHtml: html })}
                placeholder="Write freely about your day..."
              />
            </div>

            <div className="journal-prompts-grid">
              <div>
                <label className="field-label">Daily Achievements</label>
                <textarea
                  value={form.achievements}
                  onChange={(e) => setForm({ ...form, achievements: e.target.value })}
                  placeholder="Wins & progress today..."
                />
              </div>
              <div>
                <label className="field-label">Things Learned Today</label>
                <textarea
                  value={form.learned}
                  onChange={(e) => setForm({ ...form, learned: e.target.value })}
                  placeholder="Key insight, concept, or skill..."
                />
              </div>
              <div>
                <label className="field-label">Challenges & Experiences</label>
                <textarea
                  value={form.challenges}
                  onChange={(e) => setForm({ ...form, challenges: e.target.value })}
                  placeholder="What was hard and how you handled it..."
                />
              </div>
              <div>
                <label className="field-label">Gratitude</label>
                <textarea
                  value={form.gratitude}
                  onChange={(e) => setForm({ ...form, gratitude: e.target.value })}
                  placeholder="Three things you're grateful for..."
                />
              </div>
            </div>

            <div>
              <label className="field-label">Daily Reflection</label>
              <textarea
                value={form.reflection}
                onChange={(e) => setForm({ ...form, reflection: e.target.value })}
                placeholder="Closing thought for tomorrow..."
              />
            </div>

            <div className="edit-form-actions">
              <button type="submit" className="btn-primary">
                {editingId ? "Update Entry" : "Save Entry"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setShowEditor(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="journal-layout">
        <div className="journal-feed">
          {loading ? (
            <p className="mytasks-empty">Loading journal entries...</p>
          ) : entries.length === 0 ? (
            <div className="empty-state light">
              <h3>No journal entries yet</h3>
              <p>Capture your thoughts, learnings, mood, and gratitude in Daybook.</p>
            </div>
          ) : (
            entries.map((entry) => (
              <article key={entry.id} className="journal-card">
                <div className="journal-card-head">
                  <div>
                    <span className="journal-date-pill">
                      <Calendar size={12} /> {entry.entry_date}
                    </span>
                    <span className="journal-mood-pill">
                      {MOOD_EMOJI[entry.mood] || "✨"} {entry.mood}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="mytasks-icon-btn" onClick={() => openEdit(entry)}>
                      <Pencil size={15} />
                    </button>
                    <button className="mytasks-icon-btn danger" onClick={() => deleteEntry(entry.id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <h3>{entry.title}</h3>
                {entry.content_html && (
                  <div
                    className="journal-html-body"
                    dangerouslySetInnerHTML={{ __html: entry.content_html }}
                  />
                )}

                <div className="journal-sections-grid">
                  {entry.achievements && (
                    <div className="j-box">
                      <strong>Achievements</strong>
                      <p>{entry.achievements}</p>
                    </div>
                  )}
                  {entry.learned && (
                    <div className="j-box">
                      <strong>Learned Today</strong>
                      <p>{entry.learned}</p>
                    </div>
                  )}
                  {entry.challenges && (
                    <div className="j-box">
                      <strong>Challenges</strong>
                      <p>{entry.challenges}</p>
                    </div>
                  )}
                  {entry.gratitude && (
                    <div className="j-box">
                      <strong>Gratitude</strong>
                      <p>{entry.gratitude}</p>
                    </div>
                  )}
                </div>
                {entry.reflection && (
                  <div className="journal-reflection">
                    <em>Reflection: {entry.reflection}</em>
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        <aside className="chart-card light">
          <h4>Journal Calendar History</h4>
          {dates.length === 0 ? (
            <p className="muted-sm">Your written entry dates will appear here.</p>
          ) : (
            <div className="history-date-list">
              {dates.map((d) => (
                <button
                  key={d.date}
                  className="history-date-item"
                  onClick={() => setMonthFilter(d.date.slice(0, 7))}
                >
                  <span>{d.date}</span>
                  <span>
                    {MOOD_EMOJI[d.mood] || "✨"} {d.mood} ({d.count})
                  </span>
                </button>
              ))}
              {monthFilter && (
                <button className="btn-inline-subtle" onClick={() => setMonthFilter("")}>
                  Show All Months
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </AppLayout>
  );
}

export default Journal;
