const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/auth");
const controller = require("./career-mentor.controller");

const router = express.Router();

router.use(requireAuth, requireRole("student"));
router.get("/preferences", controller.getPreferences);
router.put("/preferences", controller.savePreferences);
router.post("/recommendations", controller.getRecommendations);

module.exports = router;
