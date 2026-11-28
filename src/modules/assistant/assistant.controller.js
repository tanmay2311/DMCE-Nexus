const { asyncHandler } = require("../../middleware/async-handler");
const assistantService = require("./assistant.service");

const chat = asyncHandler(async (req, res) => {
  const message = req.body && req.body.message;
  res.json(await assistantService.answer(req.user.role, message));
});

module.exports = { chat };
