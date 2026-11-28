const express = require("express");
const { requireAuth } = require("../../middleware/auth");
const { currentUser, login, logout, register } = require("./auth.controller");

const router = express.Router();

router.post("/register/:role", register);
router.post("/login", login);
router.get("/me", requireAuth, currentUser);
router.post("/logout", logout);

module.exports = router;
