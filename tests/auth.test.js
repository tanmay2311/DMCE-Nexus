require("dotenv").config();

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const pool = require("../src/config/database");

const testPassword = "ValidTestPass123!";
const emailSuffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const studentEmail = `student-${emailSuffix}@example.test`;
const alumniEmail = `alumni-${emailSuffix}@example.test`;
const sessionIds = new Set();
let server;
let baseUrl;

function cookieFrom(response) {
  const setCookie = response.headers.getSetCookie().find((value) => value.startsWith("dmce.sid="));
  if (!setCookie) {
    return null;
  }
  const cookie = setCookie.split(";")[0];
  const sessionId = sessionIdFromCookie(cookie);
  if (sessionId) {
    sessionIds.add(sessionId);
  }
  return cookie;
}

function sessionIdFromCookie(cookie) {
  const value = decodeURIComponent(cookie.slice("dmce.sid=".length));
  return value.startsWith("s:") ? value.slice(2).split(".")[0] : null;
}

async function restartServer() {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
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
  const result = await response.json();
  return { response, result, cookie: cookieFrom(response) || cookie };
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

test("registration, login, session persistence, logout, and authorization", async () => {
  const publicDashboard = await request("/api/student/dashboard");
  assert.equal(publicDashboard.response.status, 401);

  const studentRegistration = await request("/api/auth/register/student", {
    method: "POST",
    body: {
      name: "Test Student",
      email: studentEmail,
      password: testPassword,
      department: "Computer Engineering",
      graduationYear: 2028
    }
  });
  assert.equal(studentRegistration.response.status, 201);
  assert.equal(studentRegistration.result.user.role, "student");
  assert.ok(studentRegistration.cookie);

  const [storedStudent] = await pool.execute(
    `SELECT u.password_hash, p.first_name, p.last_name, p.graduation_year
     FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.email = ?`,
    [studentEmail]
  );
  assert.equal(storedStudent.length, 1);
  assert.notEqual(storedStudent[0].password_hash, testPassword);
  assert.deepEqual(
    [storedStudent[0].first_name, storedStudent[0].last_name, Number(storedStudent[0].graduation_year)],
    ["Test", "Student", 2028]
  );

  const studentDashboard = await request("/api/student/dashboard", { cookie: studentRegistration.cookie });
  assert.equal(studentDashboard.response.status, 200);
  assert.equal(studentDashboard.result.profile.department, "Computer Engineering");
  const studentForbidden = await request("/api/alumni/dashboard", { cookie: studentRegistration.cookie });
  assert.equal(studentForbidden.response.status, 403);
  const adminForbidden = await request("/api/admin/dashboard", { cookie: studentRegistration.cookie });
  assert.equal(adminForbidden.response.status, 403);

  const [storedSession] = await pool.execute(
    "SELECT COUNT(*) AS count FROM user_sessions WHERE session_id = ?",
    [[...sessionIds][0]]
  );
  assert.equal(storedSession[0].count, 1);
  await restartServer();
  const restoredSession = await request("/api/auth/me", { cookie: studentRegistration.cookie });
  assert.equal(restoredSession.response.status, 200);
  assert.equal(restoredSession.result.user.email, studentEmail);

  const wrongPassword = await request("/api/auth/login", {
    method: "POST",
    body: { email: studentEmail, password: "IncorrectPassword123!" }
  });
  assert.equal(wrongPassword.response.status, 401);
  assert.match(wrongPassword.result.error, /incorrect/i);

  const studentLogin = await request("/api/auth/login", {
    method: "POST",
    body: { email: studentEmail, password: testPassword }
  });
  assert.equal(studentLogin.response.status, 200);
  assert.equal(studentLogin.result.user.role, "student");
  const sessionMe = await request("/api/auth/me", { cookie: studentLogin.cookie });
  assert.equal(sessionMe.response.status, 200);
  assert.equal(sessionMe.result.user.email, studentEmail);

  const logout = await request("/api/auth/logout", {
    method: "POST",
    cookie: studentLogin.cookie
  });
  assert.equal(logout.response.status, 200);
  const clearedCookie = logout.response.headers.getSetCookie()
    .find((value) => value.startsWith("dmce.sid="));
  assert.ok(clearedCookie);
  assert.match(clearedCookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
  assert.match(clearedCookie, /Path=\//i);
  const [deletedSession] = await pool.execute(
    "SELECT COUNT(*) AS count FROM user_sessions WHERE session_id = ?",
    [sessionIdFromCookie(studentLogin.cookie)]
  );
  assert.equal(deletedSession[0].count, 0);
  const afterLogout = await request("/api/auth/me", { cookie: studentLogin.cookie });
  assert.equal(afterLogout.response.status, 401);

  const adminRegistration = await request("/api/auth/register/admin", {
    method: "POST",
    body: {
      name: "Public Admin",
      email: `public-admin-${emailSuffix}@example.test`,
      password: testPassword,
      department: "Computer Engineering",
      graduationYear: 2028
    }
  });
  assert.equal(adminRegistration.response.status, 403);

  const alumniRegistration = await request("/api/auth/register/alumni", {
    method: "POST",
    body: {
      name: "Test Alumna",
      email: alumniEmail,
      password: testPassword,
      department: "Information Technology",
      graduationYear: 2020,
      company: "DMCE Demo Systems",
      jobTitle: "Software Engineer"
    }
  });
  assert.equal(alumniRegistration.response.status, 201);
  const alumniDashboard = await request("/api/alumni/dashboard", {
    cookie: alumniRegistration.cookie
  });
  assert.equal(alumniDashboard.response.status, 200);
  assert.equal(alumniDashboard.result.profile.company, "DMCE Demo Systems");
  assert.equal(alumniDashboard.result.profile.current_position, "Software Engineer");
  const alumniForbidden = await request("/api/student/dashboard", {
    cookie: alumniRegistration.cookie
  });
  assert.equal(alumniForbidden.response.status, 403);

  const adminEmail = process.env.DMCE_TEST_ADMIN_EMAIL;
  const adminPassword = process.env.DMCE_TEST_ADMIN_PASSWORD;
  const roleLogoutSessions = [[alumniRegistration.cookie, "/api/alumni/dashboard"]];
  if (adminEmail && adminPassword) {
    const existingAdminLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, password: adminPassword }
    });
    assert.equal(existingAdminLogin.response.status, 200);
    assert.equal(existingAdminLogin.result.user.role, "admin");
    const adminDashboard = await request("/api/admin/dashboard", {
      cookie: existingAdminLogin.cookie
    });
    assert.equal(adminDashboard.response.status, 200);
    assert.ok(Number.isFinite(Number(adminDashboard.result.totals.total_users)));
    const adminCannotAccessStudentDashboard = await request("/api/student/dashboard", {
      cookie: existingAdminLogin.cookie
    });
    assert.equal(adminCannotAccessStudentDashboard.response.status, 403);
    roleLogoutSessions.push([existingAdminLogin.cookie, "/api/admin/dashboard"]);
  }

  for (const [cookie, protectedPath] of roleLogoutSessions) {
    const roleLogout = await request("/api/auth/logout", { method: "POST", cookie });
    assert.equal(roleLogout.response.status, 200);
    const clearedRoleCookie = roleLogout.response.headers.getSetCookie()
      .find((value) => value.startsWith("dmce.sid="));
    assert.ok(clearedRoleCookie);
    assert.match(clearedRoleCookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
    assert.equal((await request("/api/auth/me", { cookie })).response.status, 401);
    assert.equal((await request(protectedPath, { cookie })).response.status, 401);
  }

  const duplicateRegistration = await request("/api/auth/register/student", {
    method: "POST",
    body: {
      name: "Duplicate Student",
      email: studentEmail,
      password: testPassword,
      department: "Computer Engineering",
      graduationYear: 2028
    }
  });
  assert.equal(duplicateRegistration.response.status, 409);

  const adminRoleInjection = await request("/api/auth/register/student", {
    method: "POST",
    body: {
      role: "admin",
      name: "Role Injection",
      email: `role-injection-${emailSuffix}@example.test`,
      password: testPassword,
      department: "Computer Engineering",
      graduationYear: 2028
    }
  });
  assert.equal(adminRoleInjection.response.status, 400);
});
