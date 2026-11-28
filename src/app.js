const path = require("node:path");
const express = require("express");
const pool = require("./config/database");
const { sessionMiddleware, sessionStore } = require("./config/session-store");
const authRoutes = require("./modules/auth/auth.routes");
const profileRoutes = require("./modules/profiles/profile.routes");
const dashboardRoutes = require("./modules/dashboard/dashboard.routes");
const adminRoutes = require("./modules/admin/admin.routes");
const jobsRoutes = require("./modules/jobs/jobs.routes");
const mentorshipRoutes = require("./modules/mentorship/mentorship.routes");
const assistantRoutes = require("./modules/assistant/assistant.routes");
const careerMentorRoutes = require("./modules/career-mentor/career-mentor.routes");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(sessionMiddleware);
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Health check database query failed:", error.message);
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api", dashboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/jobs", jobsRoutes);
app.use("/api/mentorship", mentorshipRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/career-mentor", careerMentorRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status = Number(error.statusCode || error.status || 500);
  if (status >= 500) {
    console.error("Request failed:", error.message);
  }
  res.status(status).json({
    error: status >= 500 ? "An unexpected server error occurred." : error.message
  });
});

app.locals.initializeSessionStore = () => sessionStore.onReady();
app.locals.sessionStore = sessionStore;

module.exports = app;
