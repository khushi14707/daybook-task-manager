import { useState } from "react";
import { Bot, Send, Sparkles, CheckCircle2, CalendarClock, ListPlus } from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";

const QUICK_PROMPTS = [
  { label: "Suggest Top 3 Priorities", mode: "suggest-priorities", prompt: "Suggest my top 3 priorities for today" },
  { label: "Generate Today's Schedule", mode: "generate-schedule", prompt: "Generate a realistic schedule for today" },
  { label: "Identify Overdue Tasks", mode: "overdue", prompt: "What tasks are overdue?" },
  { label: "Summarize Journal", mode: "summarize-journal", prompt: "Summarize my recent journal entries" },
  { label: "Analyze Patterns", mode: "analyze-patterns", prompt: "Analyze my productivity patterns and suggest improvements" },
];

function AIAssistant() {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      provider: "system",
      isAiGenerated: true,
      reply:
        "Welcome to Daybook AI Assistant! Ask questions about your tasks, habits, goals, and journal — or describe tasks in natural language (e.g. \"Create tasks: Finish OS Lab high 45m and Revise DBMS tomorrow\") to convert them into structured records.",
      suggestedTasks: [],
      suggestedSchedule: [],
    },
  ]);

  const sendQuery = async (text, mode = "chat") => {
    const queryText = (text ?? prompt).trim();
    if (!queryText && mode === "chat") return;

    setMessages((prev) => [...prev, { role: "user", reply: queryText }]);
    if (!text) setPrompt("");
    setLoading(true);

    try {
      const res = await API.post("/ai/ask", { prompt: queryText, mode });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          provider: res.data.provider,
          isAiGenerated: res.data.isAiGenerated,
          reply: res.data.reply,
          suggestedTasks: res.data.suggestedTasks || [],
          suggestedSchedule: res.data.suggestedSchedule || [],
          confirmed: false,
        },
      ]);
    } catch (err) {
      toast.error(err.response?.data?.message || "AI request failed");
    } finally {
      setLoading(false);
    }
  };

  const confirmActions = async (msgIndex, tasksToCreate, scheduleSlots) => {
    try {
      const res = await API.post("/ai/confirm", { tasksToCreate, scheduleSlots });
      toast.success(res.data.message);
      setMessages((prev) =>
        prev.map((m, i) => (i === msgIndex ? { ...m, confirmed: true } : m))
      );
      window.dispatchEvent(new CustomEvent("tasks-updated"));
    } catch {
      toast.error("Failed to apply AI suggestions");
    }
  };

  return (
    <AppLayout>
      <div className="header-block">
        <div className="content-header">
          <div>
            <div className="greeting-name">
              <Bot size={14} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
              Intelligence Layer
            </div>
            <h2>AI Personal Assistant</h2>
          </div>
          <span className="ai-disclaimer-badge">
            <Sparkles size={13} /> AI Suggestions require your confirmation before saving
          </span>
        </div>

        <div className="ai-quick-chips">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.mode}
              className="btn-ghost-light btn-sm"
              disabled={loading}
              onClick={() => sendQuery(qp.prompt, qp.mode)}
            >
              {qp.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ai-chat-card">
        <div className="ai-messages">
          {messages.map((m, idx) => (
            <div key={idx} className={`ai-bubble ${m.role}`}>
              {m.role === "assistant" && (
                <div className="ai-meta-tag">
                  <Bot size={13} />
                  <span>
                    AI Suggestion · Engine: {m.provider === "rule-based" ? "Built-in Rule Engine" : m.provider}
                  </span>
                </div>
              )}

              <div className="ai-text">{m.reply}</div>

              {m.suggestedTasks?.length > 0 && (
                <div className="ai-confirm-box">
                  <h5>
                    <ListPlus size={14} /> Proposed Tasks ({m.suggestedTasks.length})
                  </h5>
                  {m.suggestedTasks.map((t, tIdx) => (
                    <div key={tIdx} className="ai-preview-row">
                      <span>{t.title}</span>
                      <span className={`pill ${t.priority.toLowerCase()}`}>{t.priority}</span>
                      <span className="meta-chip">{t.category}</span>
                      <span className="meta-chip">{t.dueDate}</span>
                      <span className="meta-chip">{t.estimatedMinutes}m</span>
                    </div>
                  ))}
                  {m.confirmed ? (
                    <div className="ai-confirmed-tag">
                      <CheckCircle2 size={14} /> Created in workspace!
                    </div>
                  ) : (
                    <button
                      className="btn-primary btn-sm"
                      onClick={() => confirmActions(idx, m.suggestedTasks, [])}
                    >
                      Confirm & Create {m.suggestedTasks.length} Task(s)
                    </button>
                  )}
                </div>
              )}

              {m.suggestedSchedule?.length > 0 && (
                <div className="ai-confirm-box">
                  <h5>
                    <CalendarClock size={14} /> Proposed My Day Schedule ({m.suggestedSchedule.length})
                  </h5>
                  {m.suggestedSchedule.map((s, sIdx) => (
                    <div key={sIdx} className="ai-preview-row">
                      <strong>
                        {s.startTime}–{s.endTime}
                      </strong>
                      <span>{s.title}</span>
                      <span className="meta-chip">{s.period}</span>
                    </div>
                  ))}
                  {m.confirmed ? (
                    <div className="ai-confirmed-tag">
                      <CheckCircle2 size={14} /> Applied to My Day!
                    </div>
                  ) : (
                    <button
                      className="btn-primary btn-sm"
                      onClick={() => confirmActions(idx, [], m.suggestedSchedule)}
                    >
                      Confirm & Apply to My Day
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && <div className="ai-bubble assistant">Thinking using your workspace data...</div>}
        </div>

        <form
          className="ai-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            sendQuery();
          }}
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Ask anything or type "Create tasks: Finish OS Lab high 45m, Practice SQL joins tomorrow"...'
          />
          <button type="submit" className="btn-primary" disabled={loading}>
            <Send size={15} /> Send
          </button>
        </form>
      </div>
    </AppLayout>
  );
}

export default AIAssistant;
