const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/auth");
const controller = require("./mentorship.controller");

const router = express.Router();

router.use(requireAuth);
router.get("/requests/mine", requireRole("student"), controller.getMyRequests);
router.get("/requests/received", requireRole("alumni"), controller.getReceivedRequests);
router.get("/connections", requireRole("alumni"), controller.getConnections);
router.get("/mentors", requireRole("student"), controller.getMentors);
router.get("/mentors/:alumniId", requireRole("student"), controller.getMentor);
router.post("/requests", requireRole("student"), controller.createRequest);
router.patch("/requests/:requestId", requireRole("alumni"), controller.updateRequest);

module.exports = router;
