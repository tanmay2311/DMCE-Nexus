const { asyncHandler } = require("../../middleware/async-handler");
const mentorshipService = require("./mentorship.service");

const getMentors = asyncHandler(async (req, res) => {
  res.json({ mentors: await mentorshipService.listMentors(req.query) });
});

const getMentor = asyncHandler(async (req, res) => {
  res.json({ mentor: await mentorshipService.getMentor(req.params.alumniId, req.user.id) });
});

const createRequest = asyncHandler(async (req, res) => {
  res.status(201).json({ request: await mentorshipService.createRequest(req.user.id, req.body) });
});

const getMyRequests = asyncHandler(async (req, res) => {
  res.json({ requests: await mentorshipService.listStudentRequests(req.user.id) });
});

const getReceivedRequests = asyncHandler(async (req, res) => {
  res.json({ requests: await mentorshipService.listAlumniRequests(req.user.id) });
});

const getConnections = asyncHandler(async (req, res) => {
  res.json({ connections: await mentorshipService.listAlumniConnections(req.user.id) });
});

const updateRequest = asyncHandler(async (req, res) => {
  res.json(await mentorshipService.updateRequest(
    req.user.id,
    req.params.requestId,
    req.body && req.body.status
  ));
});

module.exports = {
  createRequest,
  getConnections,
  getMentor,
  getMentors,
  getMyRequests,
  getReceivedRequests,
  updateRequest
};
