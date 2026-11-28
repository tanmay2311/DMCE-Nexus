const assistantMessages = document.querySelector("#assistant-chat-messages");
const assistantForm = document.querySelector("#assistant-chat-form");
const assistantInput = document.querySelector("#assistant-chat-input");
const assistantSendButton = document.querySelector("#assistant-send-button");
const assistantPageMessage = document.querySelector("#assistant-page-message");
const assistantCharacterCount = document.querySelector("#assistant-character-count");
const assistantSuggestionButtons = document.querySelectorAll(".assistant-suggestion");

function showAssistantPageMessage(message, type = "danger") {
  assistantPageMessage.textContent = message;
  assistantPageMessage.className = `alert alert-${type}`;
}

function appendChatMessage(role, text) {
  const article = document.createElement("article");
  article.className = `chat-message chat-message-${role}`;
  const label = document.createElement("span");
  label.className = "chat-message-label";
  label.textContent = role === "user" ? "You" : "DMCE Assistant";
  const bubble = document.createElement("p");
  bubble.className = "chat-bubble mb-0";
  bubble.textContent = text;
  article.append(label, bubble);
  assistantMessages.append(article);
  return article;
}

function appendAssistantReferences(container, links, opportunities, mentors) {
  const resources = (links || []).filter((link) =>
    typeof link.href === "string" && link.href.startsWith("/") && !link.href.startsWith("//")
  );
  const records = [
    ...(opportunities || []).map((item) => ({
      title: item.title,
      detail: [item.company, item.location].filter(Boolean).join(" · "),
      href: item.href
    })),
    ...(mentors || []).map((item) => ({
      title: item.name,
      detail: [item.jobTitle, item.company].filter(Boolean).join(" at "),
      href: item.href
    }))
  ].filter((item) => typeof item.href === "string" && item.href.startsWith("/") && !item.href.startsWith("//"));

  if (!resources.length && !records.length) {
    return;
  }
  const list = document.createElement("div");
  list.className = "assistant-reference-list";
  for (const resource of resources) {
    const link = document.createElement("a");
    link.className = "btn btn-sm btn-outline-primary";
    link.href = resource.href;
    link.textContent = resource.label;
    list.append(link);
  }
  for (const record of records) {
    const link = document.createElement("a");
    link.className = "assistant-reference-card";
    link.href = record.href;
    const title = document.createElement("span");
    title.className = "fw-semibold";
    title.textContent = record.title;
    const detail = document.createElement("span");
    detail.className = "small text-secondary";
    detail.textContent = record.detail || "View details";
    link.append(title, detail);
    list.append(link);
  }
  container.append(list);
}

function appendAssistantResponse(result) {
  const article = appendChatMessage("assistant", result.answer);
  appendAssistantReferences(article, result.links, result.opportunities, result.mentors);
}

function updateAssistantCharacterCount() {
  assistantCharacterCount.textContent = `${assistantInput.value.length} / 500`;
}

async function sendAssistantMessage(message) {
  assistantPageMessage.classList.add("d-none");
  appendChatMessage("user", message);
  const typing = document.createElement("div");
  typing.className = "assistant-typing text-secondary small";
  typing.setAttribute("role", "status");
  typing.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>DMCE Assistant is thinking…';
  assistantMessages.append(typing);
  assistantMessages.scrollTop = assistantMessages.scrollHeight;
  assistantSendButton.disabled = true;
  assistantInput.disabled = true;
  assistantSuggestionButtons.forEach((button) => {
    button.disabled = true;
  });

  try {
    const response = await fetch("/api/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "The assistant couldn't answer just now. Please try again.");
    }
    appendAssistantResponse(result);
  } catch (error) {
    const message = error.name === "TypeError" || error.name === "SyntaxError"
      ? "The assistant is temporarily unavailable. Please try again."
      : error.message;
    appendChatMessage("assistant", message || "The assistant is temporarily unavailable. Please try again.");
  } finally {
    typing.remove();
    assistantSendButton.disabled = false;
    assistantInput.disabled = false;
    assistantSuggestionButtons.forEach((button) => {
      button.disabled = false;
    });
    assistantInput.focus();
    assistantMessages.scrollTop = assistantMessages.scrollHeight;
  }
}

assistantForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!assistantForm.reportValidity()) {
    return;
  }
  const message = assistantInput.value.trim();
  if (!message) {
    assistantInput.focus();
    return;
  }
  assistantInput.value = "";
  updateAssistantCharacterCount();
  sendAssistantMessage(message);
});

assistantInput.addEventListener("input", updateAssistantCharacterCount);
assistantInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    assistantForm.requestSubmit();
  }
});

document.querySelector("#assistant-suggestions").addEventListener("click", (event) => {
  const button = event.target.closest(".assistant-suggestion");
  if (!button) {
    return;
  }
  assistantInput.value = button.textContent.trim();
  updateAssistantCharacterCount();
  assistantForm.requestSubmit();
});

async function initializeAssistant() {
  try {
    const response = await fetch("/api/auth/me");
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok || !["student", "alumni"].includes(result.user.role)) {
      window.location.replace("/");
      return;
    }

    const role = result.user.role;
    const dashboard = document.querySelector("#assistant-dashboard-link");
    dashboard.href = role === "student" ? "/dashboards/student.html" : "/dashboards/alumni.html";
    const opportunities = document.querySelector("#assistant-opportunities-link");
    const mentorship = document.querySelector("#assistant-mentorship-link");
    const careerMentor = document.querySelector("#assistant-career-mentor-link");
    if (role === "student") {
      opportunities.href = "/jobs.html";
      opportunities.innerHTML = '<i class="bi bi-briefcase me-1" aria-hidden="true"></i>Opportunities';
      mentorship.href = "/discover-mentors.html";
      mentorship.innerHTML = '<i class="bi bi-people me-1" aria-hidden="true"></i>Discover Mentors';
      careerMentor.classList.remove("d-none");
    } else {
      opportunities.href = "/manage-jobs.html";
      opportunities.innerHTML = '<i class="bi bi-briefcase me-1" aria-hidden="true"></i>Manage Opportunities';
      mentorship.href = "/manage-mentorship.html";
      mentorship.innerHTML = '<i class="bi bi-chat-square-heart me-1" aria-hidden="true"></i>Mentorship';
      document.querySelector(".alumni-suggestion").classList.remove("d-none");
    }
    opportunities.classList.remove("d-none");
    mentorship.classList.remove("d-none");
  } catch {
    showAssistantPageMessage("We couldn't connect to DMCE Nexus. Refresh the page to try again.");
  }
}

initializeAssistant();
