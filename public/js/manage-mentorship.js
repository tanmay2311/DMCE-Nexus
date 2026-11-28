const alumniMentorshipMessage = document.querySelector("#alumni-mentorship-message");
const pendingList = document.querySelector("#pending-mentorship-list");
const acceptedList = document.querySelector("#accepted-mentorship-list");
const pastList = document.querySelector("#past-mentorship-list");

const requestStatusLabels = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  completed: "Completed"
};

function addAlumniRequestText(parent, tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function studentInitials(request) {
  return [request.firstName, request.lastName]
    .filter(Boolean)
    .map((part) => part.trim()[0])
    .join("")
    .toUpperCase() || "DM";
}

function renderStudentAvatar(request) {
  const avatar = document.createElement("div");
  avatar.className = "profile-avatar";
  avatar.textContent = studentInitials(request);
  return avatar;
}

function renderEmptyMessage(container, message) {
  container.replaceChildren();
  const column = document.createElement("div");
  column.className = "col-12";
  const panel = document.createElement("div");
  panel.className = "empty-state dashboard-panel p-4 text-center";
  addAlumniRequestText(panel, "i", "bi bi-inbox empty-state-icon", "");
  addAlumniRequestText(panel, "p", "text-secondary mb-0", message);
  column.append(panel);
  container.append(column);
}

function renderRequestCards(container, requests, { actions = false, emptyMessage }) {
  container.replaceChildren();
  if (!requests.length) {
    renderEmptyMessage(container, emptyMessage);
    return;
  }
  for (const request of requests) {
    const column = document.createElement("div");
    column.className = "col-md-6";
    const card = document.createElement("article");
    card.className = "dashboard-panel h-100 p-4";
    const header = document.createElement("div");
    header.className = "d-flex align-items-center gap-3";
    header.append(renderStudentAvatar(request));
    const identity = document.createElement("div");
    addAlumniRequestText(identity, "h3", "h5 fw-bold mb-1", `${request.firstName || ""} ${request.lastName || ""}`.trim() || "DMCE Student");
    addAlumniRequestText(identity, "p", "small text-secondary mb-0", [request.department, request.graduationYear, request.location].filter(Boolean).join(" · "));
    header.append(identity);
    const status = addAlumniRequestText(
      card,
      "span",
      `badge rounded-pill status-badge mt-3 status-${request.status}`,
      requestStatusLabels[request.status] || request.status
    );
    status.dataset.status = request.status;
    const message = document.createElement("blockquote");
    message.className = "blockquote small border-start border-3 ps-3 mt-3 mb-0";
    message.textContent = request.message;
    card.prepend(header);
    card.append(message);
    if (request.skills) {
      addAlumniRequestText(card, "p", "small mt-3 mb-0", `Skills: ${request.skills}`);
    }
    if (request.bio) {
      addAlumniRequestText(card, "p", "small text-secondary mt-2 mb-0", request.bio);
    }
    if (actions) {
      const buttons = document.createElement("div");
      buttons.className = "d-flex gap-2 mt-3";
      for (const [nextStatus, label, style] of [
        ["accepted", "Accept", "btn-primary"],
        ["rejected", "Decline", "btn-outline-secondary"]
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `btn ${style} btn-sm`;
        button.textContent = label;
        button.addEventListener("click", () => updateMentorshipRequest(request, nextStatus, button));
        buttons.append(button);
      }
      card.append(buttons);
    }
    column.append(card);
    container.append(column);
  }
}

async function updateMentorshipRequest(request, status, button) {
  button.disabled = true;
  try {
    const response = await fetch(`/api/mentorship/requests/${encodeURIComponent(request.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't update this request. Please try again.");
    }
    showAlumniMentorshipMessage(
      status === "accepted" ? "Mentorship request accepted." : "Mentorship request declined.",
      "success"
    );
    await loadAlumniMentorship();
  } catch (error) {
    showAlumniMentorshipMessage(error.message || "We couldn't update this request. Please try again.");
    button.disabled = false;
  }
}

function showAlumniMentorshipMessage(message, type = "danger") {
  alumniMentorshipMessage.textContent = message;
  alumniMentorshipMessage.className = `alert alert-${type}`;
}

async function loadAlumniMentorship() {
  try {
    const [requestsResponse, connectionsResponse] = await Promise.all([
      fetch("/api/mentorship/requests/received"),
      fetch("/api/mentorship/connections")
    ]);
    if (requestsResponse.status === 401 || connectionsResponse.status === 401) {
      window.location.replace("/");
      return;
    }
    const [requestsResult, connectionsResult] = await Promise.all([
      requestsResponse.json(),
      connectionsResponse.json()
    ]);
    if (!requestsResponse.ok || !connectionsResponse.ok) {
      throw new Error(requestsResult.error || connectionsResult.error || "We couldn't load mentorship activity.");
    }
    const requests = requestsResult.requests;
    const pending = requests.filter((request) => request.status === "pending");
    const acceptedIds = new Set(connectionsResult.connections.map((request) => String(request.id)));
    const accepted = requests.filter((request) => acceptedIds.has(String(request.id)));
    const past = requests.filter((request) => ["rejected", "completed"].includes(request.status));
    document.querySelector("#pending-request-count").textContent =
      `${pending.length} ${pending.length === 1 ? "request" : "requests"}`;
    document.querySelector("#accepted-connection-count").textContent =
      `${accepted.length} ${accepted.length === 1 ? "connection" : "connections"}`;
    renderRequestCards(pendingList, pending, {
      actions: true,
      emptyMessage: "There are no mentorship requests waiting for your response."
    });
    renderRequestCards(acceptedList, accepted, {
      emptyMessage: "Accepted mentorship connections will appear here."
    });
    renderRequestCards(pastList, past, {
      emptyMessage: "Declined or completed mentorship requests will appear here."
    });
  } catch (error) {
    showAlumniMentorshipMessage(error.message || "We couldn't load mentorship activity. Please try again.");
    renderEmptyMessage(pendingList, "Mentorship requests could not be loaded.");
    acceptedList.replaceChildren();
    pastList.replaceChildren();
  }
}

loadAlumniMentorship();
