const jobList = document.querySelector("#job-list");
const jobsMessage = document.querySelector("#jobs-message");
const filtersForm = document.querySelector("#job-filters");
const resultsCount = document.querySelector("#results-count");

const jobTypeLabels = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract"
};

function showMessage(element, message, type = "danger") {
  element.textContent = message;
  element.className = `alert alert-${type}`;
}

function formatSalary(job) {
  if (job.salaryMin === null || job.salaryMin === undefined) {
    return "Salary not specified";
  }
  const currency = job.salaryCurrency || "INR";
  const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 });
  return `${formatter.format(Number(job.salaryMin))} – ${formatter.format(Number(job.salaryMax))}`;
}

function addIconText(parent, iconClass, text) {
  const item = document.createElement("span");
  item.className = "d-inline-flex align-items-center gap-2 text-secondary small";
  const icon = document.createElement("i");
  icon.className = `bi ${iconClass}`;
  icon.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.textContent = text;
  item.append(icon, label);
  parent.append(item);
}

function renderJobs(jobs) {
  jobList.replaceChildren();
  resultsCount.textContent = `${jobs.length} ${jobs.length === 1 ? "opportunity" : "opportunities"}`;
  if (jobs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "col-12";
    const panel = document.createElement("div");
    panel.className = "empty-state dashboard-panel p-5 text-center";
    const icon = document.createElement("i");
    icon.className = "bi bi-search empty-state-icon";
    icon.setAttribute("aria-hidden", "true");
    const heading = document.createElement("h3");
    heading.className = "h5 fw-bold mt-3";
    heading.textContent = "No opportunities found";
    const description = document.createElement("p");
    description.className = "text-secondary mb-0";
    description.textContent = "Try adjusting your search or filters.";
    panel.append(icon, heading, description);
    empty.append(panel);
    jobList.append(empty);
    return;
  }

  for (const job of jobs) {
    const column = document.createElement("div");
    column.className = "col-md-6";
    const card = document.createElement("article");
    card.className = "job-card dashboard-panel h-100 p-4";
    const cardTop = document.createElement("div");
    cardTop.className = "d-flex justify-content-between align-items-start gap-3";
    const companyMark = document.createElement("span");
    companyMark.className = "company-avatar";
    companyMark.textContent = (job.company || "DM").trim().slice(0, 2).toUpperCase();
    const type = document.createElement("span");
    type.className = "badge rounded-pill text-bg-light";
    type.textContent = jobTypeLabels[job.jobType] || "Opportunity";
    cardTop.append(companyMark, type);

    const title = document.createElement("h3");
    title.className = "h5 fw-bold mt-3 mb-1";
    title.textContent = job.title;
    const company = document.createElement("p");
    company.className = "fw-semibold text-primary mb-3";
    company.textContent = job.company;
    const details = document.createElement("div");
    details.className = "d-flex flex-wrap gap-3 mb-3";
    addIconText(details, "bi-geo-alt", job.location);
    addIconText(details, "bi-cash-stack", formatSalary(job));

    const skills = document.createElement("p");
    skills.className = "small text-secondary line-clamp-2 mb-3";
    skills.textContent = job.requiredSkills || "Skills discussed during the application process.";
    const footer = document.createElement("div");
    footer.className = "d-flex flex-wrap justify-content-between align-items-center gap-2 border-top pt-3";
    const applicantInfo = document.createElement("span");
    applicantInfo.className = "small text-secondary";
    applicantInfo.textContent = job.hasApplied
      ? "Application submitted"
      : `${job.applicationsCount} ${Number(job.applicationsCount) === 1 ? "application" : "applications"}`;
    const viewLink = document.createElement("a");
    viewLink.className = "btn btn-primary btn-sm";
    viewLink.href = `/opportunity.html?id=${encodeURIComponent(job.id)}`;
    viewLink.textContent = job.hasApplied ? "View opportunity" : "View Opportunity";
    footer.append(applicantInfo, viewLink);
    card.append(cardTop, title, company, details, skills, footer);
    column.append(card);
    jobList.append(column);
  }
}

async function loadJobs() {
  const parameters = new URLSearchParams(new FormData(filtersForm));
  for (const [key, value] of [...parameters.entries()]) {
    if (!value.trim()) {
      parameters.delete(key);
    }
  }
  const query = parameters.toString();
  jobsMessage.classList.add("d-none");
  jobList.innerHTML = '<div class="col-12"><div class="dashboard-panel p-5 text-center"><span class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading opportunities</span></span><p class="text-secondary mt-3 mb-0">Finding opportunities from your network…</p></div></div>';
  try {
    const response = await fetch(`/api/jobs${query ? `?${query}` : ""}`);
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/?returnTo=%2Fjobs.html#join");
      return;
    }
    if (response.status === 403) {
      showMessage(jobsMessage, "This opportunity directory is available to student accounts.");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load opportunities. Please try again.");
    }
    renderJobs(result.jobs);
  } catch {
    showMessage(jobsMessage, "We couldn't load opportunities. Please try again.");
    jobList.replaceChildren();
  }
}

filtersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  loadJobs();
});

document.querySelector("#clear-filters").addEventListener("click", () => {
  filtersForm.reset();
  loadJobs();
});

loadJobs();
