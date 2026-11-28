const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/auth");
const controller = require("./assistant.controller");

const router = express.Router();

router.use(requireAuth, requireRole("student", "alumni"));
router.post("/chat", controller.chat);

module.exports = router;
