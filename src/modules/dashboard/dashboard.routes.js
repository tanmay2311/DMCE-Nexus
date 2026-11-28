const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/auth");
const { adminDashboard, alumniDashboard, studentDashboard } = require("./dashboard.controller");

const router = express.Router();

router.get("/student/dashboard", requireAuth, requireRole("student"), studentDashboard);
router.get("/alumni/dashboard", requireAuth, requireRole("alumni"), alumniDashboard);
router.get("/admin/dashboard", requireAuth, requireRole("admin"), adminDashboard);

module.exports = router;
