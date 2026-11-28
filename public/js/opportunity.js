const opportunityContent = document.querySelector("#opportunity-content");
const opportunityMessage = document.querySelector("#opportunity-message");
const opportunityId = new URLSearchParams(window.location.search).get("id");

const jobTypeLabels = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract"
};

function showMessage(message, type = "danger") {
  opportunityMessage.textContent = message;
  opportunityMessage.className = `alert alert-${type}`;
}

function addDetail(list, label, value) {
  const heading = document.createElement("dt");
  heading.className = "col-sm-4";
  heading.textContent = label;
  const description = document.createElement("dd");
  description.className = "col-sm-8";
  description.textContent = value || "Not specified";
  list.append(heading, description);
}

function formatSalary(job) {
  if (job.salaryMin === null || job.salaryMin === undefined) {
    return "Not specified";
  }
  const currency = job.salaryCurrency || "INR";
  const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 });
  return `${formatter.format(Number(job.salaryMin))} – ${formatter.format(Number(job.salaryMax))}`;
}

function formatDeadline(value) {
  if (!value) {
    return "Open until filled";
  }
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(year, month - 1, day)
  );
}

function renderOpportunity(job) {
  opportunityContent.replaceChildren();
  const panel = document.createElement("article");
  panel.className = "dashboard-panel p-4 p-md-5";
  const header = document.createElement("div");
  header.className = "d-flex flex-wrap align-items-start justify-content-between gap-3";
  const titleSection = document.createElement("div");
  const type = document.createElement("span");
  type.className = "badge rounded-pill text-bg-light mb-3";
  type.textContent = jobTypeLabels[job.jobType] || "Opportunity";
  const title = document.createElement("h1");
  title.className = "h2 fw-bold";
  title.textContent = job.title;
  const company = document.createElement("p");
  company.className = "text-primary fw-semibold mb-0";
  company.textContent = job.company;
  titleSection.append(type, title, company);
  const companyAvatar = document.createElement("span");
  companyAvatar.className = "company-avatar company-avatar-lg";
  companyAvatar.textContent = job.company.trim().slice(0, 2).toUpperCase();
  header.append(titleSection, companyAvatar);

  const detailList = document.createElement("dl");
  detailList.className = "row g-2 opportunity-detail-list mt-4";
  addDetail(detailList, "Location", job.location);
  addDetail(detailList, "Opportunity type", jobTypeLabels[job.jobType]);
  addDetail(detailList, "Salary range", formatSalary(job));
  addDetail(
    detailList,
    "Application deadline",
    formatDeadline(job.applicationDeadline)
  );
  addDetail(detailList, "Shared by", job.posterName);
  addDetail(detailList, "Required skills", job.requiredSkills);

  const descriptionHeading = document.createElement("h2");
  descriptionHeading.className = "h5 fw-bold mt-4";
  descriptionHeading.textContent = "About the opportunity";
  const description = document.createElement("p");
  description.className = "text-secondary pre-line";
  description.textContent = job.description;

  const applyPanel = document.createElement("section");
  applyPanel.className = "application-panel p-4 mt-4";
  const applyHeading = document.createElement("h2");
  applyHeading.className = "h5 fw-bold";
  applyHeading.textContent = "Ready to take the next step?";
  const applyDescription = document.createElement("p");
  applyDescription.className = "text-secondary";
  applyDescription.textContent = "Submit your application through DMCE Nexus. The opportunity author will be able to review your profile.";
  if (job.hasApplied) {
    const appliedBadge = document.createElement("span");
    appliedBadge.className = "badge text-bg-success";
    appliedBadge.textContent = "Application submitted";
    applyPanel.append(applyHeading, applyDescription, appliedBadge);
  } else {
    const applyForm = document.createElement("form");
    applyForm.id = "application-form";
    const coverLabel = document.createElement("label");
    coverLabel.className = "form-label";
    coverLabel.htmlFor = "cover-letter";
    coverLabel.textContent = "Short note to the opportunity author (optional)";
    const coverLetter = document.createElement("textarea");
    coverLetter.id = "cover-letter";
    coverLetter.className = "form-control";
    coverLetter.name = "coverLetter";
    coverLetter.rows = 3;
    coverLetter.maxLength = 3000;
    coverLetter.placeholder = "Share a brief introduction or relevant experience.";
    const submit = document.createElement("button");
    submit.className = "btn btn-primary mt-3";
    submit.type = "submit";
    submit.textContent = "Apply Now";
    applyForm.append(coverLabel, coverLetter, submit);
    applyForm.addEventListener("submit", (event) => submitApplication(event, applyForm, submit));
    applyPanel.append(applyHeading, applyDescription, applyForm);
  }

  panel.append(header, detailList, descriptionHeading, description, applyPanel);
  if (job.applicationUrl) {
    const externalLink = document.createElement("a");
    externalLink.className = "btn btn-outline-primary mt-3";
    externalLink.href = job.applicationUrl;
    externalLink.target = "_blank";
    externalLink.rel = "noopener noreferrer";
    externalLink.textContent = "Visit external application page";
    applyPanel.append(externalLink);
  }
  opportunityContent.append(panel);
}

async function submitApplication(event, form, button) {
  event.preventDefault();
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Submitting…';
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(opportunityId)}/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      showMessage(result.error || "We couldn't complete your request. Please try again.");
      return;
    }
    showMessage("Your application has been submitted.", "success");
    await loadOpportunity();
  } catch {
    showMessage("We couldn't complete your request. Please try again.");
  } finally {
    button.disabled = false;
    button.textContent = "Apply Now";
  }
}

async function loadOpportunity() {
  if (!opportunityId) {
    showMessage("Choose an opportunity from the directory to view its details.");
    opportunityContent.replaceChildren();
    return;
  }
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(opportunityId)}`);
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "This opportunity could not be found.");
    }
    document.title = `${result.job.title} | DMCE Nexus`;
    renderOpportunity(result.job);
  } catch (error) {
    showMessage(error.message || "We couldn't load this opportunity. Please try again.");
    opportunityContent.replaceChildren();
  }
}

loadOpportunity();
