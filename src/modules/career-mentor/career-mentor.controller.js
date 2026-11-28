const { asyncHandler } = require("../../middleware/async-handler");
const matchingService = require("./matching.service");

const getPreferences = asyncHandler(async (req, res) => {
  res.json(await matchingService.getPreferences(req.user.id));
});

const savePreferences = asyncHandler(async (req, res) => {
  res.json(await matchingService.savePreferences(req.user.id, req.body));
});

const getRecommendations = asyncHandler(async (req, res) => {
  res.json(await matchingService.recommendMentors(req.user.id));
});

module.exports = { getPreferences, getRecommendations, savePreferences };
