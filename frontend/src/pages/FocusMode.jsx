import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Play, Pause, RotateCcw, CheckCircle2, Flame, Clock } from "lucide-react";
import toast from "react-hot-toast";
import AppLayout from "../components/AppLayout";
import API from "../services/api.jsx";

const PRESET_MODES = [
  { key: "Focus", label: "Deep Focus", minutes: 25, color: "#6c5ce7" },
  { key: "Short Break", label: "Short Break", minutes: 5, color: "#22c55e" },
  { key: "Long Break", label: "Long Break", minutes: 15, color: "#0ea5e9" },
];

const playChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio restrictions
  }
};

function FocusMode() {
  const location = useLocation();
  const [mode, setMode] = useState(PRESET_MODES[0]);
  const [durationMins, setDurationMins] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  const [tasks, setTasks] = useState([]);
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [sessions, setSessions] = useState([]);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [totalMinutes, setTotalMinutes] = useState(0);

  const completedRef = useRef(false);

  const loadData = useCallback(async () => {
    try {
      const [taskRes, focusRes] = await Promise.all([API.get("/tasks"), API.get("/focus")]);
      const activeTasks = (taskRes.data || []).filter((t) => t.status !== "Completed");
      setTasks(activeTasks);
      setSessions(focusRes.data.sessions || []);
      setTodayMinutes(focusRes.data.todayMinutes || 0);
      setTotalMinutes(focusRes.data.totalMinutes || 0);

      if (location.state?.taskId) {
        setSelectedTaskId(String(location.state.taskId));
      }
    } catch (err) {
      console.error("Failed loading focus data:", err);
    }
  }, [location.state]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const logCompletedSession = useCallback(
    async (minsLogged) => {
      try {
        await API.post("/focus", {
          taskId: selectedTaskId ? Number(selectedTaskId) : null,
          durationMinutes: minsLogged,
          mode: mode.key,
        });
        playChime();
        toast.success(`${mode.key} session (${minsLogged}m) logged!`);
        loadData();
      } catch {
        toast.error("Failed to save focus session");
      }
    },
    [selectedTaskId, mode.key, loadData]
  );

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setRunning(false);
          if (!completedRef.current) {
            completedRef.current = true;
            logCompletedSession(durationMins);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, durationMins, logCompletedSession]);

  const selectMode = (preset) => {
    setRunning(false);
    completedRef.current = false;
    setMode(preset);
    setDurationMins(preset.minutes);
    setSecondsLeft(preset.minutes * 60);
  };

  const setCustomDuration = (mins) => {
    setRunning(false);
    completedRef.current = false;
    setDurationMins(mins);
    setSecondsLeft(mins * 60);
  };

  const handleToggleRun = () => {
    if (secondsLeft === 0) {
      completedRef.current = false;
      setSecondsLeft(durationMins * 60);
    }
    setRunning((r) => !r);
  };

  const handleReset = () => {
    setRunning(false);
    completedRef.current = false;
    setSecondsLeft(durationMins * 60);
  };

  const handleFinishEarly = async () => {
    const elapsedSeconds = durationMins * 60 - secondsLeft;
    const elapsedMins = Math.max(1, Math.round(elapsedSeconds / 60));
    setRunning(false);
    completedRef.current = true;
    await logCompletedSession(elapsedMins);
    setSecondsLeft(durationMins * 60);
    completedRef.current = false;
  };

  const totalSecs = durationMins * 60;
  const progress = totalSecs === 0 ? 0 : (totalSecs - secondsLeft) / totalSecs;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <AppLayout>
      <div className="content-header">
        <div>
          <div className="greeting-name">Pomodoro & Deep Work</div>
          <h2>Focus Timer</h2>
        </div>
        <div className="focus-stats-pills">
          <div className="focus-pill">
            <Flame size={15} />
            <span>Today: {todayMinutes}m</span>
          </div>
          <div className="focus-pill">
            <Clock size={15} />
            <span>Total: {(totalMinutes / 60).toFixed(1)}h</span>
          </div>
        </div>
      </div>

      <div className="focus-layout">
        <div className="focus-timer-card">
          <div className="focus-mode-tabs">
            {PRESET_MODES.map((p) => (
              <button
                key={p.key}
                className={mode.key === p.key ? "active" : ""}
                onClick={() => selectMode(p)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="focus-ring-wrap">
            <svg width="240" height="240" viewBox="0 0 240 240">
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke="var(--border-light)"
                strokeWidth="10"
              />
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke={mode.color}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 120 120)"
                style={{ transition: "stroke-dashoffset 0.5s linear" }}
              />
            </svg>
            <div className="focus-time-center">
              <div className="focus-digits">
                {mm}:{ss}
              </div>
              <div className="focus-mode-sub">{mode.label}</div>
            </div>
          </div>

          {mode.key === "Focus" && (
            <div className="focus-presets">
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  className={durationMins === m ? "active" : ""}
                  onClick={() => setCustomDuration(m)}
                >
                  {m}m
                </button>
              ))}
            </div>
          )}

          <div className="focus-task-picker">
            <label className="field-label">Linked Task (Optional)</label>
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
            >
              <option value="">General Deep Work (No specific task)</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.priority}] {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="focus-controls">
            <button className="btn-primary focus-main-btn" onClick={handleToggleRun}>
              {running ? <Pause size={18} /> : <Play size={18} />}
              {running ? "Pause" : "Start Timer"}
            </button>
            <button className="btn-ghost-light" onClick={handleReset} title="Reset">
              <RotateCcw size={16} />
            </button>
            <button
              className="btn-ghost-light"
              onClick={handleFinishEarly}
              title="Complete & Log Session Now"
            >
              <CheckCircle2 size={16} /> Log Now
            </button>
          </div>
        </div>

        <div className="focus-history-card">
          <h4>Recent Focus Sessions</h4>
          {sessions.length === 0 ? (
            <p className="mytasks-empty">
              Complete a focus session to start tracking your deep work hours!
            </p>
          ) : (
            <div className="focus-history-list">
              {sessions.map((s) => (
                <div key={s.id} className="focus-history-row">
                  <div>
                    <div className="focus-history-title">
                      {s.taskTitle || `${s.mode} Session`}
                    </div>
                    <div className="focus-history-meta">
                      {s.mode} · {new Date(s.completedAt).toLocaleString()}
                    </div>
                  </div>
                  <span className="focus-duration-badge">{s.durationMinutes}m</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

export default FocusMode;
