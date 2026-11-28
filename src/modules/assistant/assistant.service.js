const localProvider = require("./local-provider");

const MAX_MESSAGE_LENGTH = 500;

class AssistantError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function validateMessage(value) {
  if (typeof value !== "string") {
    throw new AssistantError(400, "Enter a message for the assistant.");
  }
  const message = value.trim();
  if (!message) {
    throw new AssistantError(400, "Enter a message before sending.");
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new AssistantError(400, `Messages must be no more than ${MAX_MESSAGE_LENGTH} characters.`);
  }
  return message;
}

async function answer(role, messageInput) {
  if (!["student", "alumni"].includes(role)) {
    throw new AssistantError(403, "The assistant is available to students and alumni.");
  }
  const message = validateMessage(messageInput);
  return localProvider.respond(role, message);
}

module.exports = { AssistantError, answer };
