const myMentorshipList = document.querySelector("#my-mentorship-list");
const myMentorshipMessage = document.querySelector("#my-mentorship-message");

const mentorshipStatusLabels = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  completed: "Completed"
};

function addRequestText(parent, tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function formatRequestDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function createRequestAvatar(request) {
  const avatar = document.createElement("div");
  avatar.className = "profile-avatar";
  if (request.profileImage) {
    const image = document.createElement("img");
    image.src = request.profileImage;
    image.alt = `${request.firstName || ""} ${request.lastName || ""}`.trim();
    image.addEventListener("error", () => {
      image.remove();
      avatar.textContent = requestInitials(request);
    }, { once: true });
    avatar.append(image);
  } else {
    avatar.textContent = requestInitials(request);
  }
  return avatar;
}

function requestInitials(request) {
  return [request.firstName, request.lastName]
    .filter(Boolean)
    .map((part) => part.trim()[0])
    .join("")
    .toUpperCase() || "DM";
}

function renderSummary(requests) {
  document.querySelector("#mentorship-total-count").textContent = requests.length;
  document.querySelector("#mentorship-pending-count").textContent =
    requests.filter((request) => request.status === "pending").length;
  document.querySelector("#mentorship-accepted-count").textContent =
    requests.filter((request) => request.status === "accepted").length;
  document.querySelector("#mentorship-rejected-count").textContent =
    requests.filter((request) => request.status === "rejected").length;
}

function renderMyRequests(requests) {
  myMentorshipList.replaceChildren();
  renderSummary(requests);
  if (!requests.length) {
    const column = document.createElement("div");
    column.className = "col-12";
    const panel = document.createElement("div");
    panel.className = "empty-state dashboard-panel p-5 text-center";
    const icon = document.createElement("i");
    icon.className = "bi bi-chat-square-text empty-state-icon";
    icon.setAttribute("aria-hidden", "true");
    addRequestText(panel, "h2", "h5 fw-bold mt-3", "Your mentorship journey starts with a conversation.");
    addRequestText(panel, "p", "text-secondary mb-0", "You haven't sent a mentorship request yet. Find an alumnus whose experience matches your goals.");
    const link = document.createElement("a");
    link.className = "btn btn-primary mt-2";
    link.href = "/discover-mentors.html";
    link.textContent = "Discover Mentors";
    panel.prepend(icon);
    panel.append(link);
    column.append(panel);
    myMentorshipList.append(column);
    return;
  }

  for (const request of requests) {
    const column = document.createElement("div");
    column.className = "col-md-6";
    const card = document.createElement("article");
    card.className = `dashboard-panel mentorship-request-card mentorship-${request.status} h-100 p-4`;
    const top = document.createElement("div");
    top.className = "d-flex justify-content-between align-items-start gap-3";
    const identity = document.createElement("div");
    identity.className = "d-flex align-items-center gap-3";
    identity.append(createRequestAvatar(request));
    const identityText = document.createElement("div");
    addRequestText(
      identityText,
      "h3",
      "h5 fw-bold mb-1",
      `${request.firstName || ""} ${request.lastName || ""}`.trim() || "DMCE Alumnus"
    );
    addRequestText(
      identityText,
      "p",
      "text-primary fw-semibold mb-0",
      [request.jobTitle, request.company].filter(Boolean).join(" · ") || "DMCE Alumni"
    );
    identity.append(identityText);
    const status = addRequestText(
      top,
      "span",
      `badge rounded-pill status-badge mentorship-status-${request.status}`,
      mentorshipStatusLabels[request.status] || request.status
    );
    status.dataset.status = request.status;
    top.prepend(identity);
    const details = document.createElement("div");
    details.className = "d-flex flex-wrap gap-2 mt-3";
    for (const [iconName, label] of [
      ["bi-mortarboard", request.department],
      ["bi-calendar3", request.graduationYear]
    ]) {
      if (!label) {
        continue;
      }
      const item = document.createElement("span");
      item.className = "request-detail-chip";
      const icon = document.createElement("i");
      icon.className = `bi ${iconName}`;
      icon.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.textContent = label;
      item.append(icon, text);
      details.append(item);
    }
    const message = document.createElement("blockquote");
    message.className = "request-message mt-3 mb-0";
    const quoteIcon = document.createElement("i");
    quoteIcon.className = "bi bi-quote me-2";
    quoteIcon.setAttribute("aria-hidden", "true");
    message.append(quoteIcon);
    const messageText = document.createElement("span");
    messageText.textContent = request.message;
    message.append(messageText);
    const footer = document.createElement("div");
    footer.className = "d-flex flex-wrap justify-content-between gap-2 border-top mt-3 pt-3";
    const sentAt = document.createElement("span");
    sentAt.className = "small text-secondary";
    sentAt.innerHTML = '<i class="bi bi-send me-1" aria-hidden="true"></i>';
    sentAt.append(document.createTextNode(`Sent ${formatRequestDate(request.createdAt)}`));
    footer.append(sentAt);
    if (new Date(request.updatedAt) > new Date(request.createdAt)) {
      const updatedAt = document.createElement("span");
      updatedAt.className = "small text-secondary";
      updatedAt.innerHTML = '<i class="bi bi-arrow-repeat me-1" aria-hidden="true"></i>';
      updatedAt.append(document.createTextNode(`Updated ${formatRequestDate(request.updatedAt)}`));
      footer.append(updatedAt);
    }
    card.append(top, details, message, footer);
    column.append(card);
    myMentorshipList.append(column);
  }
}

async function loadMyRequests() {
  try {
    const response = await fetch("/api/mentorship/requests/mine");
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load your mentorship requests.");
    }
    renderMyRequests(result.requests);
  } catch (error) {
    myMentorshipMessage.textContent = error.message || "We couldn't load your mentorship requests. Please try again.";
    myMentorshipMessage.className = "alert alert-danger";
    myMentorshipList.replaceChildren();
  }
}

loadMyRequests();
