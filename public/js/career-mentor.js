const careerMentorForm = document.querySelector("#career-mentor-preferences-form");
const careerMentorMessage = document.querySelector("#career-mentor-message");
const careerMentorRecommendations = document.querySelector("#career-mentor-recommendations");
const saveCareerPreferencesButton = document.querySelector("#save-career-preferences");
const findCareerMentorsButton = document.querySelector("#find-career-mentors");
const careerPreferenceFields = [
  "skills",
  "careerInterests",
  "preferredIndustry",
  "careerGoal",
  "preferredTechnologies"
];

function showCareerMentorMessage(message, type = "danger") {
  careerMentorMessage.textContent = message;
  careerMentorMessage.className = `alert alert-${type}`;
}

function getCareerPreferences() {
  return Object.fromEntries(
    careerPreferenceFields.map((field) => [field, careerMentorForm.elements[field].value.trim()])
  );
}

async function careerMentorRequest(url, options = {}) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (response.status === 401) {
    window.location.replace("/");
    return null;
  }
  if (!response.ok) {
    throw new Error(result.error || "We couldn't complete that request. Please try again.");
  }
  return result;
}

function createMentorAvatar(mentor) {
  const avatar = document.createElement("div");
  avatar.className = "profile-avatar profile-avatar-lg";
  const name = mentorDisplayName(mentor);
  if (mentor.profileImage) {
    const image = document.createElement("img");
    image.src = mentor.profileImage;
    image.alt = name;
    image.addEventListener("error", () => {
      image.remove();
      avatar.textContent = mentorInitials(name);
    }, { once: true });
    avatar.append(image);
  } else {
    avatar.textContent = mentorInitials(name);
  }
  return avatar;
}

function mentorDisplayName(mentor) {
  return [mentor.firstName, mentor.lastName].filter(Boolean).join(" ").trim() || "DMCE Alumnus";
}

function mentorInitials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "DM";
}

function appendMentorDetail(parent, iconName, value) {
  if (!value) {
    return;
  }
  const detail = document.createElement("span");
  detail.className = "request-detail-chip";
  const icon = document.createElement("i");
  icon.className = `bi ${iconName}`;
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.textContent = value;
  detail.append(icon, text);
  parent.append(detail);
}

function renderCareerMentorEmpty(message) {
  const panel = document.createElement("div");
  panel.className = "empty-state dashboard-panel p-4 p-md-5 text-center";
  const icon = document.createElement("i");
  icon.className = "bi bi-search empty-state-icon";
  icon.setAttribute("aria-hidden", "true");
  const heading = document.createElement("h3");
  heading.className = "h5 fw-bold mt-3";
  heading.textContent = "No close matches yet";
  const description = document.createElement("p");
  description.className = "text-secondary mb-0";
  description.textContent = message;
  const link = document.createElement("a");
  link.className = "btn btn-outline-primary mt-3";
  link.href = "/discover-mentors.html";
  link.textContent = "Browse All Mentors";
  panel.append(icon, heading, description, link);
  careerMentorRecommendations.replaceChildren(panel);
}

function renderCareerMentors(recommendations, emptyMessage) {
  careerMentorRecommendations.replaceChildren();
  if (!recommendations.length) {
    renderCareerMentorEmpty(emptyMessage || "Try broadening your preferences or browse public alumni profiles.");
    return;
  }

  for (const mentor of recommendations) {
    const card = document.createElement("article");
    card.className = "dashboard-panel career-mentor-card p-4";
    const top = document.createElement("div");
    top.className = "d-flex flex-wrap justify-content-between align-items-start gap-3";
    const identity = document.createElement("div");
    identity.className = "d-flex align-items-center gap-3";
    identity.append(createMentorAvatar(mentor));
    const nameAndRole = document.createElement("div");
    const name = document.createElement("h3");
    name.className = "h5 fw-bold mb-1";
    name.textContent = mentorDisplayName(mentor);
    const role = document.createElement("p");
    role.className = "text-primary fw-semibold mb-0";
    role.textContent = [mentor.jobTitle, mentor.company].filter(Boolean).join(" at ") || "DMCE Alumnus";
    nameAndRole.append(name, role);
    identity.append(nameAndRole);

    const score = document.createElement("span");
    score.className = "match-score-badge";
    score.setAttribute("aria-label", `${mentor.matchScore}% profile match`);
    const scoreIcon = document.createElement("i");
    scoreIcon.className = "bi bi-stars me-1";
    scoreIcon.setAttribute("aria-hidden", "true");
    score.append(scoreIcon, document.createTextNode(`${mentor.matchScore}% match`));
    top.append(identity, score);

    const details = document.createElement("div");
    details.className = "d-flex flex-wrap gap-2 mt-3";
    appendMentorDetail(details, "bi-mortarboard", mentor.department);
    appendMentorDetail(details, "bi-calendar3", mentor.graduationYear);
    appendMentorDetail(details, "bi-geo-alt", mentor.location);

    const skills = document.createElement("p");
    skills.className = "small text-secondary mt-3 mb-2";
    skills.textContent = mentor.skills ? `Skills: ${mentor.skills}` : "Skills have not been added to this profile.";
    const reasonHeading = document.createElement("h4");
    reasonHeading.className = "small fw-bold mt-3 mb-2";
    reasonHeading.textContent = "Why this profile matches";
    const reasons = document.createElement("ul");
    reasons.className = "career-match-reasons mb-3";
    for (const reason of mentor.reasons) {
      const item = document.createElement("li");
      item.textContent = reason;
      reasons.append(item);
    }
    const actions = document.createElement("div");
    actions.className = "d-flex flex-wrap gap-2 border-top pt-3";
    const profileLink = document.createElement("a");
    profileLink.className = "btn btn-outline-primary btn-sm";
    const mentorProfileUrl = `/mentor-profile.html?id=${encodeURIComponent(mentor.id)}`;
    profileLink.href = mentorProfileUrl;
    profileLink.innerHTML = '<i class="bi bi-person-vcard me-1" aria-hidden="true"></i>View Profile';
    const requestLink = document.createElement("a");
    requestLink.className = "btn btn-primary btn-sm";
    requestLink.href = `${mentorProfileUrl}#mentorship-request-form`;
    requestLink.innerHTML = '<i class="bi bi-chat-square-heart me-1" aria-hidden="true"></i>Send Mentorship Request';
    actions.append(profileLink, requestLink);
    card.append(top, details, skills, reasonHeading, reasons, actions);
    careerMentorRecommendations.append(card);
  }
}

async function loadCareerPreferences() {
  try {
    const result = await careerMentorRequest("/api/career-mentor/preferences");
    if (!result) {
      return;
    }
    for (const field of careerPreferenceFields) {
      careerMentorForm.elements[field].value = result.preferences[field] || "";
    }
    const department = result.profile.department || "Department not set on your profile";
    document.querySelector("#career-mentor-department").textContent = `Department: ${department}`;
  } catch (error) {
    showCareerMentorMessage(error.message || "We couldn't load your saved preferences.");
  }
}

async function saveCareerPreferences() {
  return careerMentorRequest("/api/career-mentor/preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(getCareerPreferences())
  });
}

careerMentorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  careerMentorMessage.classList.add("d-none");
  saveCareerPreferencesButton.disabled = true;
  saveCareerPreferencesButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Saving…';
  try {
    const result = await saveCareerPreferences();
    if (result) {
      showCareerMentorMessage("Your career preferences have been saved.", "success");
    }
  } catch (error) {
    showCareerMentorMessage(error.message || "We couldn't save your preferences. Please try again.");
  } finally {
    saveCareerPreferencesButton.disabled = false;
    saveCareerPreferencesButton.innerHTML = '<i class="bi bi-bookmark-check me-1" aria-hidden="true"></i>Save Preferences';
  }
});

findCareerMentorsButton.addEventListener("click", async () => {
  careerMentorMessage.classList.add("d-none");
  findCareerMentorsButton.disabled = true;
  saveCareerPreferencesButton.disabled = true;
  findCareerMentorsButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Finding matches…';
  careerMentorRecommendations.innerHTML = '<div class="dashboard-panel p-4 text-secondary"><span class="spinner-border spinner-border-sm text-primary me-2" role="status"></span>Looking for alumni who may fit your goals…</div>';
  try {
    const saved = await saveCareerPreferences();
    if (!saved) {
      return;
    }
    const result = await careerMentorRequest("/api/career-mentor/recommendations", { method: "POST" });
    if (!result) {
      return;
    }
    renderCareerMentors(result.recommendations, result.message);
    if (result.message && !result.recommendations.length) {
      showCareerMentorMessage(result.message, "info");
    } else {
      showCareerMentorMessage("Here are mentors whose experience may align with your goals.", "success");
    }
  } catch (error) {
    showCareerMentorMessage(error.message || "We couldn't generate recommendations. Please try again.");
    careerMentorRecommendations.replaceChildren();
  } finally {
    findCareerMentorsButton.disabled = false;
    saveCareerPreferencesButton.disabled = false;
    findCareerMentorsButton.innerHTML = '<i class="bi bi-stars me-1" aria-hidden="true"></i>Find Suitable Mentors';
  }
});

loadCareerPreferences();
