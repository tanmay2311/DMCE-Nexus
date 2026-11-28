const { asyncHandler } = require("../../middleware/async-handler");
const { getAdminDashboard, getAlumniDashboard, getStudentDashboard } = require("./dashboard.service");

const studentDashboard = asyncHandler(async (req, res) => {
  res.json(await getStudentDashboard(req.user));
});

const alumniDashboard = asyncHandler(async (req, res) => {
  res.json(await getAlumniDashboard(req.user));
});

const adminDashboard = asyncHandler(async (req, res) => {
  res.json(await getAdminDashboard(req.user));
});

module.exports = { adminDashboard, alumniDashboard, studentDashboard };
