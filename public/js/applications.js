const applicationsList = document.querySelector("#applications-list");
const applicationsMessage = document.querySelector("#applications-message");

const applicationStatusLabels = {
  under_review: "Under Review",
  shortlisted: "Shortlisted",
  selected: "Selected",
  not_selected: "Not Selected"
};

function addText(parent, tagName, className, value) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  element.textContent = value;
  parent.append(element);
  return element;
}

function renderApplications(applications) {
  applicationsList.replaceChildren();
  if (applications.length === 0) {
    const column = document.createElement("div");
    column.className = "col-12";
    const panel = document.createElement("div");
    panel.className = "empty-state dashboard-panel p-5 text-center";
    const icon = document.createElement("i");
    icon.className = "bi bi-send empty-state-icon";
    icon.setAttribute("aria-hidden", "true");
    addText(panel, "h2", "h5 fw-bold mt-3", "Your next step starts with an opportunity.");
    addText(panel, "p", "text-secondary", "You haven't applied to any opportunities yet. Explore available openings to get started.");
    const link = document.createElement("a");
    link.className = "btn btn-primary mt-2";
    link.href = "/jobs.html";
    link.textContent = "Explore Opportunities";
    panel.prepend(icon);
    panel.append(link);
    column.append(panel);
    applicationsList.append(column);
    return;
  }

  for (const application of applications) {
    const column = document.createElement("div");
    column.className = "col-md-6";
    const card = document.createElement("article");
    card.className = "dashboard-panel h-100 p-4";
    const top = document.createElement("div");
    top.className = "d-flex align-items-start justify-content-between gap-3";
    const identity = document.createElement("div");
    addText(identity, "p", "eyebrow mb-2", application.jobType.replace("_", " "));
    addText(identity, "h2", "h5 fw-bold mb-1", application.title);
    addText(identity, "p", "text-primary fw-semibold mb-0", application.company);
    top.append(identity);
    const status = addText(
      top,
      "span",
      "badge rounded-pill status-badge",
      applicationStatusLabels[application.applicationStatus] || application.applicationStatus
    );
    status.dataset.status = application.applicationStatus;
    const meta = document.createElement("div");
    meta.className = "d-flex flex-wrap gap-3 text-secondary small mt-3";
    addText(meta, "span", "", `Location: ${application.location}`);
    addText(meta, "span", "", `Applied ${new Date(application.appliedAt).toLocaleDateString()}`);
    card.append(top, meta);
    if (application.coverLetter) {
      addText(card, "p", "small text-secondary mt-3 mb-0", application.coverLetter);
    }
    const link = document.createElement("a");
    link.className = "btn btn-outline-primary btn-sm mt-3";
    link.href = `/opportunity.html?id=${encodeURIComponent(application.jobId)}`;
    link.textContent = "View Opportunity";
    card.append(link);
    column.append(card);
    applicationsList.append(column);
  }
}

async function loadApplications() {
  try {
    const response = await fetch("/api/jobs/mine/applications");
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      applicationsMessage.textContent = result.error || "We couldn't load your applications. Please try again.";
      applicationsMessage.className = "alert alert-danger";
      applicationsList.replaceChildren();
      return;
    }
    renderApplications(result.applications);
  } catch {
    applicationsMessage.textContent = "We couldn't load your applications. Please try again.";
    applicationsMessage.className = "alert alert-danger";
    applicationsList.replaceChildren();
  }
}

loadApplications();
