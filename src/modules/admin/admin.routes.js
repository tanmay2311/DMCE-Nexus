const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/auth");
const {
  changeJobStatus,
  changeUserStatus,
  getJobs,
  getMentorshipRequests,
  getUsers,
  removeJob
} = require("./admin.controller");

const router = express.Router();

router.use(requireAuth, requireRole("admin"));
router.get("/users", getUsers);
router.patch("/users/:userId/status", changeUserStatus);
router.get("/jobs", getJobs);
router.patch("/jobs/:jobId/status", changeJobStatus);
router.delete("/jobs/:jobId", removeJob);
router.get("/mentorship/requests", getMentorshipRequests);

module.exports = router;
