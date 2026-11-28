const { asyncHandler } = require("../../middleware/async-handler");
const { listUsers, updateUserStatus } = require("./admin.service");
const jobsService = require("../jobs/jobs.service");
const mentorshipService = require("../mentorship/mentorship.service");

const getUsers = asyncHandler(async (req, res) => {
  res.json({ users: await listUsers() });
});

const changeUserStatus = asyncHandler(async (req, res) => {
  res.json(await updateUserStatus(req.params.userId, req.body && req.body.status));
});

const getJobs = asyncHandler(async (req, res) => {
  res.json({ jobs: await jobsService.listAdminJobs() });
});

const changeJobStatus = asyncHandler(async (req, res) => {
  res.json(await jobsService.setAdminJobStatus(req.params.jobId, req.body && req.body.status));
});

const removeJob = asyncHandler(async (req, res) => {
  await jobsService.deleteAdminJob(req.params.jobId);
  res.json({ message: "Opportunity removed successfully." });
});

const getMentorshipRequests = asyncHandler(async (req, res) => {
  res.json({ requests: await mentorshipService.listAdminRequests() });
});

module.exports = {
  changeJobStatus,
  changeUserStatus,
  getJobs,
  getMentorshipRequests,
  getUsers,
  removeJob
};
