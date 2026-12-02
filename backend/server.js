const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();
require("./db");

const { createRateLimiter, securityHeaders } = require("./middleware/rateLimit");
const { syncAllUsersNotifications } = require("./utils/notificationService");

const app = express();

app.use(securityHeaders);
app.use(
  cors({
    origin: process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(",").map((s) => s.trim())
      : true,
    credentials: true,
  })
);
app.use(express.json({ limit: "5mb" }));

const authLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: "Too many auth attempts, please wait a minute.",
});
const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: "Rate limit exceeded, please slow down.",
});

const authRoutes = require("./routes/authRoutes");
const taskRoutes = require("./routes/taskRoutes");
const focusRoutes = require("./routes/focusRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const myDayRoutes = require("./routes/myDayRoutes");
const journalRoutes = require("./routes/journalRoutes");
const habitRoutes = require("./routes/habitRoutes");
const goalRoutes = require("./routes/goalRoutes");
const noteRoutes = require("./routes/noteRoutes");
const eventRoutes = require("./routes/eventRoutes");
const aiRoutes = require("./routes/aiRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const backupRoutes = require("./routes/backupRoutes");

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/tasks", apiLimiter, taskRoutes);
app.use("/api/focus", apiLimiter, focusRoutes);
app.use("/api/analytics", apiLimiter, analyticsRoutes);
app.use("/api/my-day", apiLimiter, myDayRoutes);
app.use("/api/journal", apiLimiter, journalRoutes);
app.use("/api/habits", apiLimiter, habitRoutes);
app.use("/api/goals", apiLimiter, goalRoutes);
app.use("/api/notes", apiLimiter, noteRoutes);
app.use("/api/events", apiLimiter, eventRoutes);
app.use("/api/ai", apiLimiter, aiRoutes);
app.use("/api/notifications", apiLimiter, notificationRoutes);
app.use("/api/backup", apiLimiter, backupRoutes);

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "Daybook Personal Productivity & Life Management API" });
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Centralized fallback error handler
app.use((err, req, res, next) => {
  console.error("Unhandled server error:", err.message);
  res.status(err.status || 500).json({ message: err.message || "Internal server error" });
});

const PORT = process.env.PORT || 8080;

app.listen(PORT, () => {
  console.log(`Daybook Server is running on PORT=${PORT}`);
  // Run initial notification sync and repeat every 60s for persistent scheduling
  syncAllUsersNotifications();
  setInterval(syncAllUsersNotifications, 60 * 1000).unref();
});
