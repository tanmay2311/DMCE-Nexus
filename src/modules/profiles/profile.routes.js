const express = require("express");
const { requireAuth } = require("../../middleware/auth");
const { getProfile, saveProfile } = require("./profile.controller");

const router = express.Router();

router.get("/me", requireAuth, getProfile);
router.put("/me", requireAuth, saveProfile);

module.exports = router;
