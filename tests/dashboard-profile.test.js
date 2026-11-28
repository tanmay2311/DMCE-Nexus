require("dotenv").config();

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const pool = require("../src/config/database");

const password = "ProfileTestPass123!";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const studentEmail = `profile-student-${suffix}@example.test`;
const alumniEmail = `profile-alumni-${suffix}@example.test`;
const sessionIds = new Set();
let studentId;
let alumniId;
let server;
let baseUrl;

function sessionIdFromCookie(cookie) {
  const value = decodeURIComponent(cookie.slice("dmce.sid=".length));
  return value.startsWith("s:") ? value.slice(2).split(".")[0] : null;
}

function getCookie(response) {
  const setCookie = response.headers.getSetCookie().find((value) => value.startsWith("dmce.sid="));
  if (!setCookie) {
    return null;
  }
  const cookie = setCookie.split(";")[0];
  const id = sessionIdFromCookie(cookie);
  if (id) {
    sessionIds.add(id);
  }
  return cookie;
}

async function request(path, { method = "GET", cookie, body } = {}) {
  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return {
    response,
    result: await response.json(),
    cookie: getCookie(response) || cookie
  };
}

async function register(role, email, fields) {
  return request(`/api/auth/register/${role}`, {
    method: "POST",
    body: { email, password, ...fields }
  });
}

before(async () => {
  await app.locals.initializeSessionStore();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const sessionId of sessionIds) {
    await pool.execute("DELETE FROM user_sessions WHERE session_id = ?", [sessionId]);
  }
  await pool.execute("DELETE FROM users WHERE email IN (?, ?)", [studentEmail, alumniEmail]);
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await app.locals.sessionStore.close();
  await pool.end();
});

test("profile management, dashboard summaries, and admin account controls", async () => {
  const anonymousProfile = await request("/api/profile/me");
  assert.equal(anonymousProfile.response.status, 401);

  const studentRegistration = await register("student", studentEmail, {
    name: "Profile Student",
    department: "Computer Engineering",
    graduationYear: 2028
  });
  assert.equal(studentRegistration.response.status, 201);
  studentId = studentRegistration.result.user.id;

  const alumniRegistration = await register("alumni", alumniEmail, {
    name: "Profile Alumna",
    department: "Information Technology",
    graduationYear: 2020,
    company: "Original Company",
    jobTitle: "Original Title"
  });
  assert.equal(alumniRegistration.response.status, 201);
  alumniId = alumniRegistration.result.user.id;

  const studentProfile = await request("/api/profile/me", { cookie: studentRegistration.cookie });
  assert.equal(studentProfile.response.status, 200);
  assert.equal(studentProfile.result.user.email, studentEmail);

  const unauthorizedTargetUpdate = await request("/api/profile/me", {
    method: "PUT",
    cookie: studentRegistration.cookie,
    body: {
      userId: alumniId,
      name: "Changed Other User",
      department: "Computer Engineering",
      graduationYear: 2028,
      bio: "",
      location: "",
      skills: ""
    }
  });
  assert.equal(unauthorizedTargetUpdate.response.status, 400);

  const studentUpdate = await request("/api/profile/me", {
    method: "PUT",
    cookie: studentRegistration.cookie,
    body: {
      name: "Updated Student Name",
      department: "Electronics and Telecommunication",
      graduationYear: 2029,
      bio: "Interested in accessible product design.",
      location: "Navi Mumbai",
      skills: "JavaScript, UX Research"
    }
  });
  assert.equal(studentUpdate.response.status, 200);
  assert.equal(studentUpdate.result.profile.first_name, "Updated");
  assert.equal(studentUpdate.result.profile.department, "Electronics and Telecommunication");
  assert.equal(studentUpdate.result.profile.location, "Navi Mumbai");

  const studentReloadedProfile = await request("/api/profile/me", { cookie: studentRegistration.cookie });
  assert.equal(studentReloadedProfile.response.status, 200);
  assert.equal(studentReloadedProfile.result.profile.bio, "Interested in accessible product design.");
  assert.equal(studentReloadedProfile.result.profile.skills, "JavaScript, UX Research");

  const invalidProfile = await request("/api/profile/me", {
    method: "PUT",
    cookie: studentRegistration.cookie,
    body: {
      name: "Updated Student Name",
      department: "Computer Engineering",
      graduationYear: 2200,
      bio: "",
      location: "",
      skills: ""
    }
  });
  assert.equal(invalidProfile.response.status, 400);

  const studentDashboard = await request("/api/student/dashboard", {
    cookie: studentRegistration.cookie
  });
  assert.equal(studentDashboard.response.status, 200);
  assert.ok(studentDashboard.result.profileCompletion >= 0);
  assert.ok(studentDashboard.result.recentJobOpportunities.length <= 3);
  assert.ok(studentDashboard.result.recentJobOpportunities.every((job) => job.id && job.jobType));
  assert.equal(studentDashboard.result.mentorshipSummary.total, 0);

  const alumniUpdate = await request("/api/profile/me", {
    method: "PUT",
    cookie: alumniRegistration.cookie,
    body: {
      name: "Updated Alumna",
      department: "Information Technology",
      graduationYear: 2020,
      bio: "Working with DMCE students on career growth.",
      location: "Mumbai",
      skills: "Product Strategy, Mentoring",
      company: "Updated Alumni Systems",
      jobTitle: "Senior Product Manager"
    }
  });
  assert.equal(alumniUpdate.response.status, 200);
  assert.equal(alumniUpdate.result.profile.company, "Updated Alumni Systems");
  assert.equal(alumniUpdate.result.profile.current_position, "Senior Product Manager");

  const alumniDashboard = await request("/api/alumni/dashboard", {
    cookie: alumniRegistration.cookie
  });
  assert.equal(alumniDashboard.response.status, 200);
  assert.equal(alumniDashboard.result.profile.company, "Updated Alumni Systems");
  assert.equal(alumniDashboard.result.mentorshipSummary.total, 0);

  const studentCannotManageUsers = await request("/api/admin/users", {
    cookie: studentRegistration.cookie
  });
  assert.equal(studentCannotManageUsers.response.status, 403);

  const adminEmail = process.env.DMCE_TEST_ADMIN_EMAIL;
  const adminPassword = process.env.DMCE_TEST_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const adminLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, password: adminPassword }
    });
    assert.equal(adminLogin.response.status, 200);

    const adminDashboard = await request("/api/admin/dashboard", { cookie: adminLogin.cookie });
    assert.equal(adminDashboard.response.status, 200);
    assert.ok(Number.isFinite(Number(adminDashboard.result.totals.total_users)));
    assert.ok(Number.isFinite(Number(adminDashboard.result.totals.students)));
    assert.ok(Number.isFinite(Number(adminDashboard.result.totals.alumni)));
    assert.ok(
      adminDashboard.result.recentRegistrations.some((user) => user.email === studentEmail),
      JSON.stringify(adminDashboard.result.recentRegistrations.map((user) => user.email))
    );

    const userList = await request("/api/admin/users", { cookie: adminLogin.cookie });
    assert.equal(userList.response.status, 200);
    assert.ok(userList.result.users.some((user) => user.email === alumniEmail));

    const suspended = await request(`/api/admin/users/${studentId}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "suspended" }
    });
    assert.equal(suspended.response.status, 200);
    assert.equal(suspended.result.status, "suspended");
    const suspendedProfile = await request("/api/profile/me", { cookie: studentRegistration.cookie });
    assert.equal(suspendedProfile.response.status, 401);

    const invalidStatus = await request(`/api/admin/users/${studentId}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "deleted" }
    });
    assert.equal(invalidStatus.response.status, 400);

    const protectedAdmin = await request(`/api/admin/users/${adminLogin.result.user.id}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "suspended" }
    });
    assert.equal(protectedAdmin.response.status, 403);

    const restored = await request(`/api/admin/users/${studentId}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "active" }
    });
    assert.equal(restored.response.status, 200);
  }

  const otherUserAfterAttempt = await request("/api/profile/me", {
    cookie: alumniRegistration.cookie
  });
  assert.equal(otherUserAfterAttempt.response.status, 200);
  assert.equal(otherUserAfterAttempt.result.profile.first_name, "Updated");
  assert.equal(otherUserAfterAttempt.result.profile.company, "Updated Alumni Systems");
});
