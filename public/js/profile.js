const form = document.querySelector("#profile-form");
const profileMessage = document.querySelector("#profile-message");
const alumniFields = document.querySelector("#alumni-profile-fields");
const graduationYear = document.querySelector("#profile-year");

graduationYear.max = String(new Date().getFullYear() + 10);

function showMessage(message, type) {
  profileMessage.textContent = message;
  profileMessage.className = `alert alert-${type}`;
}

function fillProfile(profile) {
  document.querySelector("#profile-name").value = [
    profile && profile.first_name,
    profile && profile.last_name
  ].filter(Boolean).join(" ");
  document.querySelector("#profile-department").value = (profile && profile.department) || "";
  document.querySelector("#profile-year").value = (profile && profile.graduation_year) || "";
  document.querySelector("#profile-location").value = (profile && profile.location) || "";
  document.querySelector("#profile-bio").value = (profile && profile.bio) || "";
  document.querySelector("#profile-skills").value = (profile && profile.skills) || "";
  document.querySelector("#profile-company").value = (profile && profile.company) || "";
  document.querySelector("#profile-job-title").value = (profile && profile.current_position) || "";
}

async function loadProfile() {
  try {
    const response = await fetch("/api/profile/me");
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "Could not load your profile.");
    }

    const role = result.user.role;
    const dashboard = `/dashboards/${encodeURIComponent(role)}.html`;
    document.body.dataset.role = role;
    if (window.addRoleNavigationLinks) {
      window.addRoleNavigationLinks(role);
    }
    document.querySelector("#dashboard-link").href = dashboard;
    document.querySelector("#cancel-profile-link").href = dashboard;
    document.querySelector("#opportunities-link").classList.toggle("d-none", role !== "student");
    document.querySelector("#applications-link").classList.toggle("d-none", role !== "student");
    document.querySelector("#discover-mentors-link").classList.toggle("d-none", role !== "student");
    document.querySelector("#mentorship-requests-link").classList.toggle("d-none", role !== "student");
    document.querySelector("#manage-mentorship-link").classList.toggle("d-none", role !== "alumni");
    document.querySelector("#admin-mentorship-link").classList.toggle("d-none", role !== "admin");
    document.querySelector("#profile-account-label").textContent =
      `Editing the profile for ${result.user.email} (${role}).`;
    alumniFields.classList.toggle("d-none", role !== "alumni");
    fillProfile(result.profile);
  } catch (error) {
    showMessage(error.message, "danger");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) {
    form.classList.add("was-validated");
    return;
  }

  const button = document.querySelector("#save-profile-button");
  const payload = Object.fromEntries(new FormData(form));
  if (alumniFields.classList.contains("d-none")) {
    delete payload.company;
    delete payload.jobTitle;
  }
  button.disabled = true;
  profileMessage.classList.add("d-none");

  try {
    const response = await fetch("/api/profile/me", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      showMessage(result.error || "Could not save your profile.", "danger");
      return;
    }
    fillProfile(result.profile);
    showMessage("Your profile changes have been saved.", "success");
  } catch {
    showMessage("Could not reach the server. Check your connection and try again.", "danger");
  } finally {
    button.disabled = false;
  }
});

loadProfile();
