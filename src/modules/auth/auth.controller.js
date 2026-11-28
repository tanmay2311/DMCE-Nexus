const { asyncHandler } = require("../../middleware/async-handler");
const pool = require("../../config/database");
const { createAccount, verifyCredentials } = require("./auth.service");

const dashboardPaths = {
  student: "/dashboards/student.html",
  alumni: "/dashboards/alumni.html",
  admin: "/dashboards/admin.html"
};

function regenerateSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        return reject(error);
      }
      req.session.userId = user.id;
      req.session.save((saveError) => {
        if (saveError) {
          return reject(saveError);
        }
        resolve();
      });
    });
  });
}

const register = asyncHandler(async (req, res) => {
  const user = await createAccount(req.params.role, req.body);
  await regenerateSession(req, user);
  res.status(201).json({
    user,
    redirectUrl: dashboardPaths[user.role]
  });
});

const login = asyncHandler(async (req, res) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const user = await verifyCredentials(body.email, body.password);
  await regenerateSession(req, user);
  res.json({
    user,
    redirectUrl: dashboardPaths[user.role]
  });
});

const currentUser = asyncHandler(async (req, res) => {
  const [profiles] = await pool.execute(
    `SELECT first_name, last_name, department, graduation_year, company, current_position
     FROM profiles WHERE user_id = ?`,
    [req.user.id]
  );
  res.json({ user: req.user, profile: profiles[0] || null });
});

const logout = (req, res, next) => {
  if (!req.session) {
    return res.status(200).json({ message: "You are logged out." });
  }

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
    res.json({ message: "You are logged out." });
  });
};

module.exports = { register, login, currentUser, logout };
