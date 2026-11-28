const adminJobsTable = document.querySelector("#admin-jobs-table");
const adminJobsMessage = document.querySelector("#admin-jobs-message");

const jobTypeLabels = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract"
};

function showMessage(message, type = "danger") {
  adminJobsMessage.textContent = message;
  adminJobsMessage.className = `alert alert-${type}`;
}

function addText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  element.textContent = text;
  parent.append(element);
  return element;
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value)) : "—";
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (response.status === 401) {
    window.location.replace("/");
    return null;
  }
  if (!response.ok) {
    throw new Error(result.error || "We couldn't complete your request. Please try again.");
  }
  return result;
}

function renderActivity(activity) {
  const list = document.querySelector("#admin-job-activity");
  list.replaceChildren();
  if (activity.length === 0) {
    addText(list, "li", "list-group-item text-secondary", "There has not been any job activity yet.");
    return;
  }
  for (const item of activity) {
    const row = document.createElement("li");
    row.className = "list-group-item d-flex flex-wrap justify-content-between gap-2";
    addText(row, "span", "fw-semibold", item.label);
    const detail = document.createElement("span");
    detail.className = "small text-secondary";
    detail.textContent = `${item.activityType === "application" ? "Application" : "Listing"} · ${item.detail} · ${formatDate(item.activityAt)}`;
    row.append(detail);
    list.append(row);
  }
}

function renderJobs(jobs) {
  adminJobsTable.replaceChildren();
  if (jobs.length === 0) {
    const row = document.createElement("tr");
    addText(row, "td", "text-secondary", "No opportunities have been posted yet.");
    row.firstElementChild.colSpan = 6;
    adminJobsTable.append(row);
    return;
  }

  for (const job of jobs) {
    const row = document.createElement("tr");
    const titleCell = document.createElement("td");
    addText(titleCell, "span", "fw-semibold d-block", job.title);
    addText(titleCell, "span", "small text-secondary", job.company);
    const alumniCell = document.createElement("td");
    addText(alumniCell, "span", "d-block", job.posterName || "DMCE alumnus");
    const typeLocation = document.createElement("td");
    typeLocation.textContent = `${jobTypeLabels[job.jobType] || job.jobType} · ${job.location}`;
    const applicantCell = document.createElement("td");
    applicantCell.textContent = job.applicationsCount;
    const statusCell = document.createElement("td");
    const status = document.createElement("select");
    status.className = "form-select form-select-sm status-select";
    status.setAttribute("aria-label", `Listing status for ${job.title}`);
    for (const value of ["active", "inactive", "removed"]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value[0].toUpperCase() + value.slice(1);
      option.selected = (job.status === "open" ? "active" : job.status) === value;
      status.append(option);
    }
    statusCell.append(status);
    const actionCell = document.createElement("td");
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "btn btn-outline-danger btn-sm";
    removeButton.textContent = "Delete";
    removeButton.addEventListener("click", () => removeJob(job));

    let savedStatus = job.status === "open" ? "active" : job.status;
    status.addEventListener("change", async () => {
      const nextStatus = status.value;
      status.disabled = true;
      try {
        const updated = await fetchJson(`/api/admin/jobs/${encodeURIComponent(job.id)}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus })
        });
        if (!updated) {
          return;
        }
        savedStatus = nextStatus;
        showMessage(`Listing status changed to ${nextStatus}.`, "success");
      } catch (error) {
        status.value = savedStatus;
        showMessage(error.message);
      } finally {
        status.disabled = false;
      }
    });
    actionCell.append(removeButton);
    row.append(titleCell, alumniCell, typeLocation, applicantCell, statusCell, actionCell);
    adminJobsTable.append(row);
  }
}

async function removeJob(job) {
  if (!window.confirm(`Permanently remove "${job.title}" and its application history?`)) {
    return;
  }
  try {
    await fetchJson(`/api/admin/jobs/${encodeURIComponent(job.id)}`, { method: "DELETE" });
    showMessage("Opportunity removed successfully.", "success");
    await loadAdminPage();
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadAdminPage() {
  adminJobsTable.innerHTML = '<tr><td colspan="6" class="text-secondary">Loading opportunities…</td></tr>';
  try {
    const [dashboard, listingData] = await Promise.all([
      fetchJson("/api/admin/dashboard"),
      fetchJson("/api/admin/jobs")
    ]);
    if (!dashboard || !listingData) {
      return;
    }
    const stats = dashboard.opportunityStats;
    document.querySelector("#stat-active-jobs").textContent = stats.active_listings;
    document.querySelector("#stat-applications").textContent = stats.total_applications;
    document.querySelector("#stat-total-jobs").textContent = stats.total_listings;
    renderActivity(dashboard.recentJobActivity);
    renderJobs(listingData.jobs);
  } catch (error) {
    showMessage(error.message);
    adminJobsTable.replaceChildren();
  }
}

loadAdminPage();
