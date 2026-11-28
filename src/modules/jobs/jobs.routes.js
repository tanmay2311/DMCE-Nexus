const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/auth");
const controller = require("./jobs.controller");

const router = express.Router();

router.use(requireAuth);

router.get("/mine/listings", requireRole("alumni"), controller.getOwnJobs);
router.get("/mine/applications", requireRole("student"), controller.getMyApplications);
router.get("/", requireRole("student"), controller.browseJobs);
router.post("/", requireRole("alumni"), controller.createJob);
router.get("/:jobId/applicants", requireRole("alumni", "admin"), controller.getApplicants);
router.patch(
  "/:jobId/applications/:applicationId/status",
  requireRole("alumni", "admin"),
  controller.updateApplicationStatus
);
router.post("/:jobId/applications", requireRole("student"), controller.applyToJob);
router.get("/:jobId", requireRole("student"), controller.getJob);
router.put("/:jobId", requireRole("alumni"), controller.updateOwnJob);
router.delete("/:jobId", requireRole("alumni"), controller.deleteOwnJob);

module.exports = router;
