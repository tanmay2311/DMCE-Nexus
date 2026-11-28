const jobForm = document.querySelector("#job-form");
const jobsContainer = document.querySelector("#my-jobs-list");
const jobsMessage = document.querySelector("#manage-jobs-message");
const cancelEditButton = document.querySelector("#cancel-edit-button");
const publishButton = document.querySelector("#publish-job-button");
const deadlineInput = document.querySelector("#job-deadline");
const applicantsModal = new bootstrap.Modal(document.querySelector("#applicants-modal"));
let editingJobId = null;
let savedJobs = [];

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

deadlineInput.min = localDateString();

const typeLabels = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract"
};
const applicationStatusLabels = {
  under_review: "Under Review",
  shortlisted: "Shortlisted",
  selected: "Selected",
  not_selected: "Not Selected"
};

function showMessage(message, type = "danger") {
  jobsMessage.textContent = message;
  jobsMessage.className = `alert alert-${type}`;
}

function addText(parent, tagName, className, value) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  element.textContent = value;
  parent.append(element);
  return element;
}

function resetForm() {
  editingJobId = null;
  jobForm.reset();
  jobForm.classList.remove("was-validated");
  document.querySelector("#job-form-heading").textContent = "Publish a new opening";
  publishButton.innerHTML = '<i class="bi bi-send me-2" aria-hidden="true"></i>Publish Opportunity';
  cancelEditButton.classList.add("d-none");
  deadlineInput.min = localDateString();
}

function populateForm(job) {
  editingJobId = String(job.id);
  jobForm.elements.title.value = job.title;
  jobForm.elements.company.value = job.company;
  jobForm.elements.description.value = job.description;
  jobForm.elements.location.value = job.location;
  jobForm.elements.jobType.value = job.jobType;
  jobForm.elements.requiredSkills.value = job.requiredSkills || "";
  jobForm.elements.salaryMin.value = job.salaryMin ?? "";
  jobForm.elements.salaryMax.value = job.salaryMax ?? "";
  jobForm.elements.salaryCurrency.value = job.salaryCurrency || "INR";
  jobForm.elements.applicationDeadline.value = job.applicationDeadline
    ? String(job.applicationDeadline).slice(0, 10)
    : "";
  jobForm.elements.applicationUrl.value = job.applicationUrl || "";
  document.querySelector("#job-form-heading").textContent = "Edit opportunity";
  publishButton.innerHTML = '<i class="bi bi-check2-circle me-2" aria-hidden="true"></i>Save Changes';
  cancelEditButton.classList.remove("d-none");
  deadlineInput.min = localDateString();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function formatSalary(job) {
  if (job.salaryMin === null || job.salaryMin === undefined) {
    return "Salary not specified";
  }
  const formatter = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: job.salaryCurrency || "INR",
    maximumFractionDigits: 0
  });
  return `${formatter.format(Number(job.salaryMin))} – ${formatter.format(Number(job.salaryMax))}`;
}

function renderJobs(jobs) {
  savedJobs = jobs;
  document.querySelector("#my-jobs-count").textContent =
    `${jobs.length} ${jobs.length === 1 ? "opportunity" : "opportunities"}`;
  jobsContainer.replaceChildren();
  if (jobs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state dashboard-panel p-5 text-center";
    const icon = document.createElement("i");
    icon.className = "bi bi-briefcase empty-state-icon";
    icon.setAttribute("aria-hidden", "true");
    addText(empty, "h3", "h5 fw-bold mt-3", "Your DMCE network is ready for its first opening.");
    addText(empty, "p", "text-secondary mb-0", "You haven't posted any opportunities yet. Share your first opening with the DMCE community.");
    empty.prepend(icon);
    jobsContainer.append(empty);
    return;
  }

  for (const job of jobs) {
    const card = document.createElement("article");
    card.className = "dashboard-panel p-4";
    const header = document.createElement("div");
    header.className = "d-flex flex-wrap justify-content-between align-items-start gap-2";
    const title = document.createElement("div");
    addText(title, "h3", "h5 fw-bold mb-1", job.title);
    addText(title, "p", "text-primary fw-semibold mb-0", job.company);
    const status = addText(
      header,
      "span",
      `badge rounded-pill ${job.status === "active" || job.status === "open" ? "text-bg-success" : "text-bg-secondary"}`,
      job.status === "open" ? "Active" : job.status[0].toUpperCase() + job.status.slice(1)
    );
    header.prepend(title);
    const metadata = document.createElement("div");
    metadata.className = "d-flex flex-wrap gap-3 text-secondary small mt-3";
    addText(metadata, "span", "", typeLabels[job.jobType] || job.jobType);
    addText(metadata, "span", "", job.location);
    addText(metadata, "span", "", formatSalary(job));
    addText(metadata, "span", "", `${job.applicationsCount} ${Number(job.applicationsCount) === 1 ? "application" : "applications"}`);
    const actions = document.createElement("div");
    actions.className = "d-flex flex-wrap gap-2 mt-3";
    const applicantsButton = document.createElement("button");
    applicantsButton.type = "button";
    applicantsButton.className = "btn btn-primary btn-sm";
    applicantsButton.innerHTML = '<i class="bi bi-people me-1" aria-hidden="true"></i>View Applicants';
    applicantsButton.addEventListener("click", () => loadApplicants(job));
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-outline-primary btn-sm";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => populateForm(job));
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-outline-danger btn-sm";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteJob(job));
    actions.append(applicantsButton, editButton, deleteButton);
    card.append(header, metadata, actions);
    jobsContainer.append(card);
  }
}

async function loadJobs() {
  jobsContainer.innerHTML = '<div class="dashboard-panel p-4 text-secondary"><span class="spinner-border spinner-border-sm text-primary me-2" role="status"></span>Loading your opportunities…</div>';
  try {
    const response = await fetch("/api/jobs/mine/listings");
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load your opportunities. Please try again.");
    }
    renderJobs(result.jobs);
  } catch {
    showMessage("We couldn't load your opportunities. Please try again.");
    jobsContainer.replaceChildren();
  }
}

async function loadApplicants(job) {
  const modalBody = document.querySelector("#applicants-modal-body");
  document.querySelector("#applicants-modal-title").textContent = job.title;
  modalBody.replaceChildren();
  const loading = document.createElement("div");
  loading.className = "text-secondary";
  loading.textContent = "Loading applicant details…";
  modalBody.append(loading);
  applicantsModal.show();

  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(job.id)}/applicants`);
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load applicants. Please try again.");
    }
    modalBody.replaceChildren();
    if (result.applicants.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state p-4 text-center";
      addText(empty, "i", "bi bi-inbox empty-state-icon", "");
      addText(empty, "p", "text-secondary mt-2 mb-0", "There are no applications for this opportunity yet.");
      modalBody.append(empty);
      return;
    }

    for (const applicant of result.applicants) {
      const card = document.createElement("article");
      card.className = "applicant-card p-3 mb-3";
      const identity = document.createElement("div");
      identity.className = "d-flex flex-wrap justify-content-between align-items-start gap-3";
      const details = document.createElement("div");
      addText(details, "h3", "h6 fw-bold mb-1", [applicant.firstName, applicant.lastName].filter(Boolean).join(" ") || applicant.email);
      addText(details, "p", "small text-secondary mb-1", applicant.email);
      addText(
        details,
        "p",
        "small text-secondary mb-1",
        [applicant.department, applicant.graduationYear].filter(Boolean).join(" · ") || "DMCE community member"
      );
      if (applicant.location) {
        addText(details, "p", "small text-secondary mb-1", applicant.location);
      }
      if (applicant.skills) {
        addText(details, "p", "small mb-1", `Skills: ${applicant.skills}`);
      }
      if (applicant.bio) {
        addText(details, "p", "small text-secondary mb-0", applicant.bio);
      }
      const status = document.createElement("select");
      status.className = "form-select form-select-sm applicant-status-select";
      status.setAttribute("aria-label", `Application status for ${applicant.email}`);
      for (const [value, label] of Object.entries(applicationStatusLabels)) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        option.selected = applicant.applicationStatus === value;
        status.append(option);
      }
      status.addEventListener("change", () => updateApplicantStatus(job.id, applicant, status));
      identity.append(details, status);
      card.append(identity);
      if (applicant.coverLetter) {
        const note = document.createElement("blockquote");
        note.className = "blockquote small border-start border-3 ps-3 mt-3 mb-0";
        note.textContent = applicant.coverLetter;
        card.append(note);
      }
      modalBody.append(card);
    }
  } catch {
    modalBody.replaceChildren();
    showMessage("We couldn't load applicants. Please try again.");
  }
}

async function updateApplicantStatus(jobId, applicant, select) {
  const originalStatus = applicant.applicationStatus;
  select.disabled = true;
  try {
    const response = await fetch(
      `/api/jobs/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(applicant.applicationId)}/status`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: select.value })
      }
    );
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't update the application status.");
    }
    applicant.applicationStatus = result.status;
    showMessage("Application status updated.", "success");
  } catch (error) {
    select.value = originalStatus;
    showMessage(error.message || "We couldn't update the application status.");
  } finally {
    select.disabled = false;
  }
}

async function deleteJob(job) {
  if (!window.confirm(`Delete "${job.title}"? Its application history will also be removed.`)) {
    return;
  }
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(job.id)}`, { method: "DELETE" });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't delete this opportunity.");
    }
    showMessage("Opportunity deleted successfully.", "success");
    if (editingJobId === String(job.id)) {
      resetForm();
    }
    await loadJobs();
  } catch (error) {
    showMessage(error.message || "We couldn't delete this opportunity.");
  }
}

jobForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!jobForm.reportValidity()) {
    jobForm.classList.add("was-validated");
    showMessage("Please complete all required fields before continuing.");
    return;
  }
  const payload = Object.fromEntries(new FormData(jobForm));
  publishButton.disabled = true;
  publishButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Saving…';
  try {
    const response = await fetch(
      editingJobId ? `/api/jobs/${encodeURIComponent(editingJobId)}` : "/api/jobs",
      {
        method: editingJobId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }
    );
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't publish this opportunity. Please try again.");
    }
    showMessage(
      editingJobId ? "Your opportunity has been updated successfully." : "Your opportunity has been published successfully.",
      "success"
    );
    resetForm();
    await loadJobs();
  } catch (error) {
    showMessage(error.message || "We couldn't complete your request. Please try again.");
  } finally {
    publishButton.disabled = false;
  }
});

cancelEditButton.addEventListener("click", resetForm);

loadJobs();
