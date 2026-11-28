const mentorProfileContent = document.querySelector("#mentor-profile-content");
const mentorProfileMessage = document.querySelector("#mentor-profile-message");
const alumniId = new URLSearchParams(window.location.search).get("id");
let currentMentor = null;

function showMentorProfileMessage(message, type = "danger") {
  mentorProfileMessage.textContent = message;
  mentorProfileMessage.className = `alert alert-${type}`;
}

function addMentorDetail(list, label, value) {
  const heading = document.createElement("dt");
  heading.className = "col-sm-4";
  heading.textContent = label;
  const detail = document.createElement("dd");
  detail.className = "col-sm-8";
  detail.textContent = value || "Not specified";
  list.append(heading, detail);
}

function mentorInitials(mentor) {
  return [mentor.firstName, mentor.lastName]
    .filter(Boolean)
    .map((part) => part.trim()[0])
    .join("")
    .toUpperCase() || "DM";
}

function renderMentor(mentor) {
  currentMentor = mentor;
  mentorProfileContent.replaceChildren();
  const panel = document.createElement("article");
  panel.className = "dashboard-panel p-4 p-md-5";
  const heading = document.createElement("div");
  heading.className = "d-flex flex-wrap align-items-center gap-3";
  const avatar = document.createElement("div");
  avatar.className = "profile-avatar profile-avatar-lg";
  if (mentor.profileImage) {
    const image = document.createElement("img");
    image.src = mentor.profileImage;
    image.alt = `${mentor.firstName} ${mentor.lastName}`;
    image.addEventListener("error", () => {
      image.remove();
      avatar.textContent = mentorInitials(mentor);
    }, { once: true });
    avatar.append(image);
  } else {
    avatar.textContent = mentorInitials(mentor);
  }
  const identity = document.createElement("div");
  const name = document.createElement("h1");
  name.className = "h2 fw-bold mb-1";
  name.textContent = `${mentor.firstName} ${mentor.lastName}`.trim();
  const title = document.createElement("p");
  title.className = "lead text-primary fw-semibold mb-0";
  title.textContent = [mentor.jobTitle, mentor.company].filter(Boolean).join(" at ") || "DMCE Alumnus";
  identity.append(name, title);
  heading.append(avatar, identity);

  const details = document.createElement("dl");
  details.className = "row g-2 opportunity-detail-list mt-4";
  addMentorDetail(details, "Department", mentor.department);
  addMentorDetail(details, "Graduation year", mentor.graduationYear);
  addMentorDetail(details, "Current role", mentor.jobTitle);
  addMentorDetail(details, "Company", mentor.company);
  addMentorDetail(details, "Location", mentor.location);
  addMentorDetail(details, "Skills", mentor.skills);

  const bioHeading = document.createElement("h2");
  bioHeading.className = "h5 fw-bold mt-4";
  bioHeading.textContent = "About";
  const bio = document.createElement("p");
  bio.className = "text-secondary pre-line";
  bio.textContent = mentor.bio || "This alumnus has not added a bio yet.";

  const requestPanel = document.createElement("section");
  requestPanel.className = "application-panel p-4 mt-4";
  const requestHeading = document.createElement("h2");
  requestHeading.className = "h5 fw-bold";
  requestHeading.textContent = "Request mentorship";
  const requestIntro = document.createElement("p");
  requestIntro.className = "text-secondary";
  requestIntro.textContent = "Tell this alumnus what you hope to learn and how they could help.";
  const requestForm = document.createElement("form");
  requestForm.id = "mentorship-request-form";
  const label = document.createElement("label");
  label.className = "form-label";
  label.htmlFor = "mentorship-message";
  label.textContent = "Your message";
  const message = document.createElement("textarea");
  message.id = "mentorship-message";
  message.className = "form-control";
  message.name = "message";
  message.rows = 4;
  message.minLength = 10;
  message.maxLength = 1000;
  message.required = true;
  message.placeholder = "Introduce yourself and share what guidance would be valuable to you.";
  const help = document.createElement("div");
  help.className = "form-text";
  help.textContent = "Write between 10 and 1,000 characters.";
  const submit = document.createElement("button");
  submit.className = "btn btn-primary mt-3";
  submit.type = "submit";
  submit.innerHTML = '<i class="bi bi-send me-2" aria-hidden="true"></i>Send Request';
  requestForm.append(label, message, help, submit);
  requestForm.addEventListener("submit", (event) => sendMentorshipRequest(event, requestForm, submit));
  requestPanel.append(requestHeading, requestIntro, requestForm);
  panel.append(heading, details, bioHeading, bio, requestPanel);
  mentorProfileContent.append(panel);

  if (mentor.existingRequestStatus === "pending") {
    showMentorProfileMessage(
      `You already have a pending mentorship request with ${mentor.firstName} ${mentor.lastName}.`,
      "info"
    );
    message.disabled = true;
    submit.disabled = true;
    submit.textContent = "Already Requested";
  } else if (mentor.existingRequestStatus === "accepted") {
    showMentorProfileMessage(
      `Your mentorship request with ${mentor.firstName} ${mentor.lastName} has been accepted.`,
      "success"
    );
    message.disabled = true;
    submit.disabled = true;
    submit.textContent = "Already Requested";
  }

  if (window.location.hash === "#mentorship-request-form") {
    requestPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    if (!message.disabled) {
      message.focus({ preventScroll: true });
    }
  }
}

async function sendMentorshipRequest(event, form, button) {
  event.preventDefault();
  if (!form.reportValidity()) {
    form.classList.add("was-validated");
    return;
  }
  button.disabled = true;
  button.textContent = "Sending…";
  form.elements.message.disabled = true;
  mentorProfileMessage.classList.add("d-none");
  try {
    const response = await fetch("/api/mentorship/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alumniId, message: form.elements.message.value })
    });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (response.status === 409) {
      showMentorProfileMessage(result.error || "A request with this alumnus already exists.", "info");
      button.textContent = "Already Requested";
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't send your request. Please try again.");
    }
    currentMentor.existingRequestStatus = "pending";
    showMentorProfileMessage(
      `Your mentorship request has been sent to ${currentMentor.firstName} ${currentMentor.lastName} successfully!`,
      "success"
    );
    button.textContent = "Request Sent";
    button.disabled = true;
    const actions = document.createElement("div");
    actions.className = "d-flex flex-wrap align-items-center gap-2 mt-3";
    const link = document.createElement("a");
    link.className = "btn btn-outline-primary";
    link.href = "/my-mentorship.html";
    link.textContent = "View My Requests";
    actions.append(link);
    form.append(actions);
  } catch (error) {
    showMentorProfileMessage(error.message || "We couldn't send your request. Please try again.");
    button.disabled = false;
    button.textContent = "Send Request";
    form.elements.message.disabled = false;
  }
}

async function loadMentor() {
  if (!alumniId) {
    showMentorProfileMessage("Choose an alumnus from the mentor directory.");
    mentorProfileContent.replaceChildren();
    return;
  }
  try {
    const response = await fetch(`/api/mentorship/mentors/${encodeURIComponent(alumniId)}`);
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "We couldn't load this alumni profile.");
    }
    document.title = `${result.mentor.firstName} ${result.mentor.lastName} | DMCE Nexus`;
    renderMentor(result.mentor);
  } catch (error) {
    showMentorProfileMessage(error.message || "We couldn't load this alumni profile.");
    mentorProfileContent.replaceChildren();
  }
}

loadMentor();
