const roleSelect = document.querySelector("#register-role");
const alumniFields = document.querySelector("#alumni-fields");
const companyInput = document.querySelector("#register-company");
const jobTitleInput = document.querySelector("#register-job-title");
const graduationYear = document.querySelector("#register-year");
const loginReturnTargets = new Set(["/jobs.html"]);
const requestedLoginReturnTarget = new URLSearchParams(window.location.search).get("returnTo");
const loginReturnTarget = loginReturnTargets.has(requestedLoginReturnTarget)
  ? requestedLoginReturnTarget
  : null;

graduationYear.max = String(new Date().getFullYear() + 10);

function showMessage(element, message, type) {
  element.textContent = message;
  element.className = `alert alert-${type}`;
}

function updateRegistrationRole() {
  const isAlumni = roleSelect.value === "alumni";
  alumniFields.classList.toggle("d-none", !isAlumni);
  companyInput.required = isAlumni;
  jobTitleInput.required = isAlumni;
}

async function submitForm(form, endpoint, messageElement) {
  if (!form.reportValidity()) {
    form.classList.add("was-validated");
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Please wait…";
  messageElement.classList.add("d-none");

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const result = await response.json();

    if (!response.ok) {
      showMessage(messageElement, result.error || "We could not complete your request.", "danger");
      return;
    }

    const destination = form.id === "login-form" &&
      result.user.role === "student" &&
      loginReturnTarget
      ? loginReturnTarget
      : result.redirectUrl;
    window.location.assign(destination);
  } catch {
    showMessage(messageElement, "Could not reach the server. Check your connection and try again.", "danger");
  } finally {
    button.disabled = false;
    button.textContent = form.id === "login-form" ? "Sign in" : "Create account";
  }
}

async function checkExistingSession() {
  try {
    const response = await fetch("/api/auth/me");
    if (!response.ok) {
      return;
    }
    const result = await response.json();
    const dashboard = {
      student: "/dashboards/student.html",
      alumni: "/dashboards/alumni.html",
      admin: "/dashboards/admin.html"
    }[result.user.role];
    if (dashboard) {
      window.location.replace(dashboard);
    }
  } catch {
    const loginMessage = document.querySelector("#login-message");
    if (loginMessage) {
      showMessage(loginMessage, "We couldn't check your sign-in right now. You can still try signing in or creating an account.", "warning");
    }
  }
}

roleSelect.addEventListener("change", updateRegistrationRole);
updateRegistrationRole();

document.querySelector("#login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  submitForm(event.currentTarget, "/api/auth/login", document.querySelector("#login-message"));
});

document.querySelector("#register-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const role = roleSelect.value;
  submitForm(
    event.currentTarget,
    `/api/auth/register/${encodeURIComponent(role)}`,
    document.querySelector("#register-message")
  );
});

checkExistingSession();

const aboutNetworkLink = document.querySelector('a[href="#about-network"]');
const homeNavigation = document.querySelector("#home-navigation");
if (aboutNetworkLink && homeNavigation) {
  aboutNetworkLink.addEventListener("click", (event) => {
    if (!homeNavigation.classList.contains("show")) {
      return;
    }
    event.preventDefault();
    const collapse = window.bootstrap && window.bootstrap.Collapse;
    if (!collapse) {
      window.location.hash = "about-network";
      return;
    }
    homeNavigation.addEventListener("hidden.bs.collapse", () => {
      document.querySelector("#about-network").scrollIntoView({ behavior: "smooth" });
      window.history.replaceState(null, "", "#about-network");
    }, { once: true });
    collapse.getOrCreateInstance(homeNavigation).hide();
  });
}
