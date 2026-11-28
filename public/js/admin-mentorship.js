const adminMentorshipTable = document.querySelector("#admin-mentorship-table");
const adminMentorshipMessage = document.querySelector("#admin-mentorship-message");
const statusFilter = document.querySelector("#mentorship-status-filter");
let allMentorshipRequests = [];

function addAdminCell(row, value, className = "") {
  const cell = document.createElement("td");
  cell.className = className;
  cell.textContent = value || "—";
  row.append(cell);
  return cell;
}

function renderAdminRequests() {
  const statusFilterValue = statusFilter.value;
  const requests = allMentorshipRequests.filter(
    (request) => !statusFilterValue || request.status === statusFilterValue
  );
  adminMentorshipTable.replaceChildren();
  if (!requests.length) {
    const row = document.createElement("tr");
    const cell = addAdminCell(row, "No mentorship requests match this status.");
    cell.colSpan = 5;
    cell.className = "text-secondary";
    adminMentorshipTable.append(row);
    return;
  }

  for (const request of requests) {
    const row = document.createElement("tr");
    addAdminCell(row, `${request.studentFirstName || ""} ${request.studentLastName || ""}`.trim() || "Student profile unavailable", "fw-semibold");
    addAdminCell(row, `${request.alumniFirstName || ""} ${request.alumniLastName || ""}`.trim() || "Alumni profile unavailable");
    addAdminCell(row, request.message);
    const statusCell = addAdminCell(row, "");
    const badge = document.createElement("span");
    badge.className = `badge rounded-pill status-badge status-${request.status}`;
    badge.dataset.status = request.status;
    badge.textContent = request.status[0].toUpperCase() + request.status.slice(1).replace("_", " ");
    statusCell.replaceChildren(badge);
    addAdminCell(
      row,
      new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(request.createdAt))
    );
    adminMentorshipTable.append(row);
  }
}

async function loadAdminMentorship() {
  try {
    const response = await fetch("/api/admin/mentorship/requests");
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load mentorship requests.");
    }
    allMentorshipRequests = result.requests;
    renderAdminRequests();
  } catch {
    adminMentorshipMessage.textContent = "We couldn't load mentorship requests. Please try again.";
    adminMentorshipMessage.className = "alert alert-danger";
    adminMentorshipTable.replaceChildren();
  }
}

statusFilter.addEventListener("change", renderAdminRequests);
loadAdminMentorship();
