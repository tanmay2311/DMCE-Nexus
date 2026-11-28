const { asyncHandler } = require("../../middleware/async-handler");
const { getOwnProfile, updateOwnProfile } = require("./profile.service");

const getProfile = asyncHandler(async (req, res) => {
  const result = await getOwnProfile(req.user.id);
  res.json(result);
});

const saveProfile = asyncHandler(async (req, res) => {
  const result = await updateOwnProfile(req.user.id, req.user.role, req.body);
  res.json(result);
});

module.exports = { getProfile, saveProfile };
