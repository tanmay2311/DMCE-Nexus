const { asyncHandler } = require("../../middleware/async-handler");
const jobsService = require("./jobs.service");

const browseJobs = asyncHandler(async (req, res) => {
  res.json({
    jobs: await jobsService.listActiveJobs(
      { search: req.query.search, location: req.query.location, type: req.query.type },
      req.user.id
    )
  });
});

const getJob = asyncHandler(async (req, res) => {
  res.json({ job: await jobsService.getActiveJob(req.params.jobId, req.user.id) });
});

const getOwnJobs = asyncHandler(async (req, res) => {
  res.json({ jobs: await jobsService.listOwnJobs(req.user.id) });
});

const createJob = asyncHandler(async (req, res) => {
  const job = await jobsService.createJob(req.user.id, req.body);
  res.status(201).json({ job });
});

const updateOwnJob = asyncHandler(async (req, res) => {
  const job = await jobsService.updateOwnJob(req.user.id, req.params.jobId, req.body);
  res.json({ job });
});

const deleteOwnJob = asyncHandler(async (req, res) => {
  await jobsService.deleteOwnJob(req.user.id, req.params.jobId);
  res.json({ message: "Opportunity deleted successfully." });
});

const applyToJob = asyncHandler(async (req, res) => {
  const application = await jobsService.applyToJob(req.user.id, req.params.jobId, req.body);
  res.status(201).json({
    application,
    message: "Your application has been submitted."
  });
});

const getMyApplications = asyncHandler(async (req, res) => {
  res.json({ applications: await jobsService.listMyApplications(req.user.id) });
});

const getApplicants = asyncHandler(async (req, res) => {
  res.json({
    applicants: await jobsService.listApplicants(req.user, req.params.jobId)
  });
});

const updateApplicationStatus = asyncHandler(async (req, res) => {
  const status = req.body && req.body.status;
  res.json(
    await jobsService.updateApplicationStatus(
      req.user,
      req.params.jobId,
      req.params.applicationId,
      status
    )
  );
});

const listAdminJobs = asyncHandler(async (req, res) => {
  res.json({ jobs: await jobsService.listAdminJobs() });
});

const updateAdminJobStatus = asyncHandler(async (req, res) => {
  const status = req.body && req.body.status;
  res.json(await jobsService.setAdminJobStatus(req.params.jobId, status));
});

const deleteAdminJob = asyncHandler(async (req, res) => {
  await jobsService.deleteAdminJob(req.params.jobId);
  res.json({ message: "Opportunity removed successfully." });
});

module.exports = {
  applyToJob,
  browseJobs,
  createJob,
  deleteAdminJob,
  deleteOwnJob,
  getApplicants,
  getJob,
  getMyApplications,
  getOwnJobs,
  listAdminJobs,
  updateAdminJobStatus,
  updateApplicationStatus,
  updateOwnJob
};
