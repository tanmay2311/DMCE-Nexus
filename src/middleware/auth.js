const pool = require("../config/database");
const { asyncHandler } = require("./async-handler");

const requireAuth = asyncHandler(async (req, res, next) => {
  const sessionUserId = req.session.userId;
  if (!sessionUserId) {
    return res.status(401).json({ error: "Please log in to continue." });
  }

  const [users] = await pool.execute(
    `SELECT id, email, role, status
     FROM users WHERE id = ?`,
    [sessionUserId]
  );
  const user = users[0];

  if (!user || user.status !== "active") {
    req.session.destroy((error) => {
      if (error) {
        return next(error);
      }
      res.clearCookie("dmce.sid", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/"
      });
      res.status(401).json({ error: "Your session is no longer active. Please log in again." });
    });
    return;
  }

  req.user = {
    id: user.id,
    email: user.email,
    role: user.role
  };
  next();
});

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to access this resource." });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
