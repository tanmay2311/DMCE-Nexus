const logoutButton = document.querySelector("#logout-button");
const logoutMessage = document.querySelector(
  "#dashboard-message, #jobs-message, #opportunity-message, #applications-message, #profile-message, #assistant-page-message, #career-mentor-message, #admin-jobs-message, #manage-jobs-message"
);

function addRoleNavigationLinks(role) {
  const menu = document.querySelector(".navbar-nav");
  if (!menu || !["student", "alumni"].includes(role)) {
    return;
  }
  const links = [
    { href: "/assistant.html", label: "DMCE Assistant", icon: "bi-chat-dots" }
  ];
  const existingHrefs = new Set(
    [...menu.querySelectorAll("a")].map((link) => link.getAttribute("href"))
  );
  for (const item of links) {
    if (existingHrefs.has(item.href)) {
      continue;
    }
    const link = document.createElement("a");
    link.className = "nav-link";
    link.href = item.href;
    if (window.location.pathname === item.href) {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
    const icon = document.createElement("i");
    icon.className = `bi ${item.icon} me-1`;
    icon.setAttribute("aria-hidden", "true");
    link.append(icon, document.createTextNode(item.label));
    menu.insertBefore(link, logoutButton || null);
    existingHrefs.add(item.href);
  }
}

async function showLogoutForAuthenticatedUser() {
  if (!logoutButton) {
    return;
  }

  try {
    const response = await fetch("/api/auth/me");
    if (response.status === 401) {
      logoutButton.remove();
      window.location.replace("/");
      return;
    }
    if (!response.ok) {
      throw new Error("We couldn't verify your sign-in.");
    }

    const result = await response.json();
    const role = result.user.role;
    const expectedRole = document.body.dataset.role;
    const allowed = expectedRole === "assistant"
      ? ["student", "alumni"].includes(role)
      : !expectedRole || expectedRole === role;

    if (!allowed) {
      const dashboardPaths = {
        student: "/dashboards/student.html",
        alumni: "/dashboards/alumni.html",
        admin: "/dashboards/admin.html"
      };
      window.location.replace(dashboardPaths[role] || "/");
      return;
    }

    document.body.classList.add("authenticated");
  } catch {
    if (logoutMessage) {
      logoutMessage.textContent = "We couldn't verify your sign-in. Refresh the page to try again.";
      logoutMessage.className = "alert alert-warning";
    }
  }
}

window.addRoleNavigationLinks = addRoleNavigationLinks;
addRoleNavigationLinks(document.body.dataset.role);
showLogoutForAuthenticatedUser();

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    if (logoutMessage) {
      logoutMessage.classList.add("d-none");
    }

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Logout request failed.");
      }
      window.location.replace("/");
    } catch {
      if (logoutMessage) {
        logoutMessage.textContent = "We couldn't log you out. Please try again.";
        logoutMessage.className = "alert alert-danger";
      }
      logoutButton.disabled = false;
    }
  });
}
