const mentorList = document.querySelector("#mentor-list");
const mentorMessage = document.querySelector("#mentors-message");
const mentorFilters = document.querySelector("#mentor-filters");
const mentorCount = document.querySelector("#mentor-results-count");
const mentorYear = document.querySelector("#mentor-year");

mentorYear.max = String(new Date().getFullYear() + 10);

function showMentorMessage(message, type = "danger") {
  mentorMessage.textContent = message;
  mentorMessage.className = `alert alert-${type}`;
}

function initials(profile) {
  return [profile.firstName, profile.lastName]
    .filter(Boolean)
    .map((part) => part.trim()[0])
    .join("")
    .toUpperCase() || "DM";
}

function createMentorAvatar(profile, large = false) {
  const avatar = document.createElement("div");
  avatar.className = `profile-avatar${large ? " profile-avatar-lg" : ""}`;
  if (profile.profileImage) {
    const image = document.createElement("img");
    image.src = profile.profileImage;
    image.alt = `${profile.firstName} ${profile.lastName}`;
    image.addEventListener("error", () => {
      image.remove();
      avatar.textContent = initials(profile);
    }, { once: true });
    avatar.append(image);
  } else {
    avatar.textContent = initials(profile);
  }
  return avatar;
}

function addMentorText(parent, tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function renderMentors(mentors) {
  mentorList.replaceChildren();
  mentorCount.textContent = `${mentors.length} ${mentors.length === 1 ? "alumnus" : "alumni"}`;
  if (!mentors.length) {
    const column = document.createElement("div");
    column.className = "col-12";
    const panel = document.createElement("div");
    panel.className = "empty-state dashboard-panel p-5 text-center";
    const icon = document.createElement("i");
    icon.className = "bi bi-people empty-state-icon";
    icon.setAttribute("aria-hidden", "true");
    addMentorText(panel, "h2", "h5 fw-bold mt-3", "No alumni match those filters yet.");
    addMentorText(panel, "p", "text-secondary mb-0", "Try a different skill, company, department, or graduation year.");
    panel.prepend(icon);
    column.append(panel);
    mentorList.append(column);
    return;
  }

  for (const mentor of mentors) {
    const column = document.createElement("div");
    column.className = "col-md-6";
    const card = document.createElement("article");
    card.className = "dashboard-panel mentor-card h-100 p-4";
    const heading = document.createElement("div");
    heading.className = "d-flex align-items-center gap-3";
    heading.append(createMentorAvatar(mentor));
    const identity = document.createElement("div");
    addMentorText(identity, "h2", "h5 fw-bold mb-1", `${mentor.firstName} ${mentor.lastName}`.trim());
    addMentorText(identity, "p", "text-primary fw-semibold mb-0", mentor.jobTitle || "DMCE Alumnus");
    heading.append(identity);
    const company = [mentor.company, mentor.location].filter(Boolean).join(" · ");
    addMentorText(card, "p", "small text-secondary mt-3 mb-2", company || "DMCE community member");
    addMentorText(
      card,
      "p",
      "small text-secondary mb-2",
      [mentor.department, mentor.graduationYear].filter(Boolean).join(" · ")
    );
    if (mentor.skills) {
      addMentorText(card, "p", "small mb-3 line-clamp-2", mentor.skills);
    }
    const view = document.createElement("a");
    view.className = "btn btn-outline-primary btn-sm mt-2";
    view.href = `/mentor-profile.html?id=${encodeURIComponent(mentor.id)}`;
    view.innerHTML = '<i class="bi bi-person-vcard me-1" aria-hidden="true"></i>View Profile';
    card.prepend(heading);
    card.append(view);
    column.append(card);
    mentorList.append(column);
  }
}

async function loadMentors() {
  mentorMessage.classList.add("d-none");
  mentorList.innerHTML = '<div class="col-12"><div class="dashboard-panel p-4 text-secondary"><span class="spinner-border spinner-border-sm text-primary me-2" role="status"></span>Finding alumni mentors…</div></div>';
  const parameters = new URLSearchParams(new FormData(mentorFilters));
  for (const [key, value] of [...parameters.entries()]) {
    if (!value.trim()) {
      parameters.delete(key);
    }
  }
  try {
    const response = await fetch(`/api/mentorship/mentors${parameters.size ? `?${parameters}` : ""}`);
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load alumni profiles. Please try again.");
    }
    renderMentors(result.mentors);
  } catch (error) {
    showMentorMessage(error.message || "We couldn't load alumni profiles. Please try again.");
    mentorList.replaceChildren();
  }
}

mentorFilters.addEventListener("submit", (event) => {
  event.preventDefault();
  loadMentors();
});

document.querySelector("#clear-mentor-filters").addEventListener("click", () => {
  mentorFilters.reset();
  loadMentors();
});

loadMentors();
