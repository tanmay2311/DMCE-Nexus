const role = document.body.dataset.role;
const dashboardMessage = document.querySelector("#dashboard-message");

function showMessage(message, type = "danger") {
  dashboardMessage.textContent = message;
  dashboardMessage.className = `alert alert-${type}`;
}

function addProfileRow(list, label, value) {
  const heading = document.createElement("dt");
  heading.className = "col-sm-4";
  heading.textContent = label;

  const detail = document.createElement("dd");
  detail.className = "col-sm-8";
  detail.textContent = value === null || value === undefined || value === "" ? "Not added yet" : value;
  list.append(heading, detail);
}

function formatDate(value) {
  if (!value) {
    return "—";
  }
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (response.status === 401) {
    window.location.replace("/");
    return null;
  }
  if (!response.ok) {
    throw new Error(result.error || "The requested information could not be loaded.");
  }
  return result;
}

function renderProfile(profile, user, completion) {
  const name = [profile && profile.first_name, profile && profile.last_name]
    .filter(Boolean)
    .join(" ");
  document.querySelector("#welcome-heading").textContent = `Welcome back, ${name || user.email}.`;

  const progress = document.querySelector("#profile-progress-bar");
  progress.style.width = `${completion}%`;
  progress.setAttribute("aria-valuenow", String(completion));
  document.querySelector("#profile-progress-label").textContent = `${completion}%`;

  const details = document.querySelector("#profile-details");
  details.replaceChildren();
  addProfileRow(details, "Department", profile && profile.department);
  addProfileRow(details, "Graduation year", profile && profile.graduation_year);
  addProfileRow(details, "Location", profile && profile.location);
  addProfileRow(details, "Bio", profile && profile.bio);
  addProfileRow(details, "Skills", profile && profile.skills);
  if (role === "alumni") {
    addProfileRow(details, "Current company", profile && profile.company);
    addProfileRow(details, "Job title", profile && profile.current_position);
  }
}

function renderPlatformActivity(activity) {
  const list = document.querySelector("#admin-platform-activity");
  list.replaceChildren();
  if (!activity || activity.length === 0) {
    const empty = document.createElement("li");
    empty.className = "list-group-item text-secondary";
    empty.textContent = "There has not been any opportunity activity yet.";
    list.append(empty);
    return;
  }
  for (const entry of activity) {
    const row = document.createElement("li");
    row.className = "list-group-item d-flex flex-wrap justify-content-between gap-2";
    const title = document.createElement("span");
    title.className = "fw-semibold";
    title.textContent = entry.label;
    const details = document.createElement("span");
    details.className = "small text-secondary";
    details.textContent = `${entry.activityType === "application" ? "Application" : "Listing"} · ${entry.detail} · ${formatDate(entry.activityAt)}`;
    row.append(title, details);
    list.append(row);
  }
}

function renderRecentRegistrations(registrations) {
  const list = document.querySelector("#recent-registrations");
  list.replaceChildren();
  if (registrations.length === 0) {
    const empty = document.createElement("li");
    empty.className = "list-group-item text-secondary";
    empty.textContent = "No registrations yet.";
    list.append(empty);
    return;
  }
  for (const user of registrations) {
    const row = document.createElement("li");
    row.className = "list-group-item d-flex flex-wrap justify-content-between gap-2";
    const identity = document.createElement("span");
    identity.textContent = `${[user.first_name, user.last_name].filter(Boolean).join(" ") || user.email} · ${user.email}`;
    const details = document.createElement("span");
    details.className = "small text-secondary";
    details.textContent = `${user.role} · ${formatDate(user.created_at)}`;
    row.append(identity, details);
    list.append(row);
  }
}

function renderMentorshipSummary(summary) {
  document.querySelector("#mentorship-pending").textContent = summary.pending;
  document.querySelector("#mentorship-accepted").textContent = summary.accepted;
  document.querySelector("#mentorship-rejected").textContent = summary.rejected;
}

function renderJobOpportunities(opportunities) {
  const container = document.querySelector("#job-opportunities");
  container.replaceChildren();
  for (const opportunity of opportunities) {
    const column = document.createElement("div");
    column.className = "col-md-6 col-xl-4";
    const card = document.createElement("article");
    card.className = "opportunity-card h-100 p-3";

    const type = document.createElement("span");
    type.className = "badge text-bg-light mb-2";
    type.textContent = {
      internship: "Internship",
      full_time: "Full-time",
      part_time: "Part-time",
      contract: "Contract"
    }[opportunity.jobType] || "Opportunity";
    const title = document.createElement("h3");
    title.className = "h6 fw-bold";
    title.textContent = opportunity.title;
    const company = document.createElement("p");
    company.className = "mb-1";
    company.textContent = opportunity.company;
    const location = document.createElement("p");
    location.className = "text-secondary small mb-0";
    location.textContent = opportunity.location;

    const viewLink = document.createElement("a");
    viewLink.className = "btn btn-outline-primary btn-sm mt-3";
    viewLink.href = `/opportunity.html?id=${encodeURIComponent(opportunity.id)}`;
    viewLink.textContent = "View Opportunity";
    card.append(type, title, company, location, viewLink);
    column.append(card);
    container.append(column);
  }
}

function addUserProfileDetails(container, user) {
  const details = document.createElement("details");
  details.className = "mt-1";
  const summary = document.createElement("summary");
  summary.className = "small text-primary";
  summary.textContent = "View profile details";
  const content = document.createElement("div");
  content.className = "small text-secondary mt-2";
  content.textContent = [
    user.bio ? `Bio: ${user.bio}` : "",
    user.location ? `Location: ${user.location}` : "",
    user.skills ? `Skills: ${user.skills}` : ""
  ].filter(Boolean).join(" · ") || "No additional profile details.";
  details.append(summary, content);
  container.append(details);
}

function renderUsers(users) {
  const tableBody = document.querySelector("#users-table-body");
  tableBody.replaceChildren();

  if (users.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.className = "text-secondary";
    cell.textContent = "No user accounts found.";
    row.append(cell);
    tableBody.append(row);
    return;
  }

  for (const user of users) {
    const row = document.createElement("tr");
    const identityCell = document.createElement("td");
    const name = document.createElement("span");
    name.className = "fw-semibold d-block";
    name.textContent = [user.first_name, user.last_name].filter(Boolean).join(" ") || "Profile not completed";
    const email = document.createElement("span");
    email.className = "small text-secondary";
    email.textContent = user.email;
    identityCell.append(name, email);
    addUserProfileDetails(identityCell, user);

    const roleCell = document.createElement("td");
    roleCell.textContent = user.role;
    const departmentCell = document.createElement("td");
    departmentCell.textContent = user.department || "—";
    const yearCell = document.createElement("td");
    yearCell.textContent = user.graduation_year || "—";
    const companyCell = document.createElement("td");
    companyCell.textContent = [user.company, user.current_position].filter(Boolean).join(" · ") || "—";
    const joinedCell = document.createElement("td");
    joinedCell.textContent = formatDate(user.created_at);

    const statusCell = document.createElement("td");
    if (user.role === "admin") {
      const badge = document.createElement("span");
      badge.className = "badge text-bg-secondary";
      badge.textContent = "Protected";
      statusCell.append(badge);
    } else {
      const select = document.createElement("select");
      select.className = "form-select form-select-sm status-select";
      select.setAttribute("aria-label", `Account status for ${user.email}`);
      for (const status of ["active", "pending", "suspended"]) {
        const option = document.createElement("option");
        option.value = status;
        option.textContent = status[0].toUpperCase() + status.slice(1);
        option.selected = user.status === status;
        select.append(option);
      }
      let savedStatus = user.status;
      select.addEventListener("change", async () => {
        const nextStatus = select.value;
        select.disabled = true;
        try {
          const update = await fetchJson(`/api/admin/users/${encodeURIComponent(user.id)}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: nextStatus })
          });
          if (!update) {
            return;
          }
          savedStatus = nextStatus;
          showMessage(`Updated ${user.email} to ${nextStatus}.`, "success");
        } catch (error) {
          select.value = savedStatus;
          showMessage(error.message);
        } finally {
          select.disabled = false;
        }
      });
      statusCell.append(select);
    }

    row.append(identityCell, roleCell, departmentCell, yearCell, companyCell, joinedCell, statusCell);
    tableBody.append(row);
  }
}

async function loadAdminDashboard() {
  const [dashboard, userList] = await Promise.all([
    fetchJson("/api/admin/dashboard"),
    fetchJson("/api/admin/users")
  ]);
  if (!dashboard || !userList) {
    return;
  }
  document.querySelector("#welcome-heading").textContent = `Welcome back, ${dashboard.user.email}.`;
  document.querySelector("#total-users").textContent = dashboard.totals.total_users;
  document.querySelector("#total-students").textContent = dashboard.totals.students;
  document.querySelector("#total-alumni").textContent = dashboard.totals.alumni;
  document.querySelector("#total-admins").textContent = dashboard.totals.admins;
  document.querySelector("#active-opportunities").textContent = dashboard.totals.active_opportunities;
  document.querySelector("#total-applications").textContent = dashboard.totals.total_applications;
  document.querySelector("#total-mentorship-requests").textContent = dashboard.mentorshipStats.total;
  document.querySelector("#pending-mentorship-requests").textContent = dashboard.mentorshipStats.pending;
  renderPlatformActivity(dashboard.recentJobActivity);
  renderRecentRegistrations(dashboard.recentRegistrations);
  renderUsers(userList.users);
}

async function loadMemberDashboard() {
  const dashboard = await fetchJson(`/api/${encodeURIComponent(role)}/dashboard`);
  if (!dashboard) {
    return;
  }
  renderProfile(dashboard.profile, dashboard.user, dashboard.profileCompletion);
  renderMentorshipSummary(dashboard.mentorshipSummary);
  if (role === "student") {
    renderJobOpportunities(dashboard.recentJobOpportunities);
    document.querySelector("#applications-review").textContent = dashboard.applicationSummary.underReview;
    document.querySelector("#applications-shortlisted").textContent = dashboard.applicationSummary.shortlisted;
    document.querySelector("#applications-selected").textContent = dashboard.applicationSummary.selected;
  } else {
    document.querySelector("#alumni-listing-count").textContent = dashboard.jobSummary.totalListings;
    document.querySelector("#alumni-applicant-count").textContent = dashboard.jobSummary.totalApplicants;
    document.querySelector("#alumni-review-count").textContent = dashboard.jobSummary.underReview;
  }
}

async function loadDashboard() {
  try {
    if (role === "admin") {
      await loadAdminDashboard();
    } else {
      await loadMemberDashboard();
    }
  } catch (error) {
    showMessage(error.message);
  }
}

loadDashboard();
