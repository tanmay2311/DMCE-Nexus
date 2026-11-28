require("dotenv").config();

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const pool = require("../src/config/database");

const password = "MentorshipTestPass123!";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const studentOneEmail = `mentorship-student-one-${suffix}@example.test`;
const studentTwoEmail = `mentorship-student-two-${suffix}@example.test`;
const alumniOneEmail = `mentorship-alumni-one-${suffix}@example.test`;
const alumniTwoEmail = `mentorship-alumni-two-${suffix}@example.test`;
const sessionIds = new Set();
const userIds = new Set();
let server;
let baseUrl;

function sessionIdFromCookie(cookie) {
  const value = decodeURIComponent(cookie.slice("dmce.sid=".length));
  return value.startsWith("s:") ? value.slice(2).split(".")[0] : null;
}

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
    cookie: cookieFrom(response) || cookie
  };
}

async function register(role, email, name, department, year, extra = {}) {
  const created = await request(`/api/auth/register/${role}`, {
    method: "POST",
    body: {
      name,
      email,
      password,
      department,
      graduationYear: year,
      ...extra
    }
  });
  assert.equal(created.response.status, 201);
  userIds.add(created.result.user.id);
  return created;
}

before(async () => {
  await app.locals.initializeSessionStore();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  const ids = [...userIds];
  if (ids.length) {
    const placeholders = ids.map(() => "?").join(", ");
    await pool.execute(
      `DELETE FROM mentorship_requests WHERE student_id IN (${placeholders}) OR alumni_id IN (${placeholders})`,
      [...ids, ...ids]
    );
    await pool.execute(`DELETE FROM users WHERE id IN (${placeholders})`, ids);
  }
  for (const sessionId of sessionIds) {
    await pool.execute("DELETE FROM user_sessions WHERE session_id = ?", [sessionId]);
  }
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await app.locals.sessionStore.close();
  await pool.end();
});

test("mentor discovery, mentorship request lifecycle, ownership, and optional seeded-account checks", async () => {
  const seededStudentEmail = process.env.DMCE_TEST_STUDENT_EMAIL;
  const seededStudentPassword = process.env.DMCE_TEST_STUDENT_PASSWORD;
  if (seededStudentEmail && seededStudentPassword) {
    const demoStudent = await request("/api/auth/login", {
      method: "POST",
      body: { email: seededStudentEmail, password: seededStudentPassword }
    });
    assert.equal(demoStudent.response.status, 200);
    const [existingRequests] = await pool.execute(
      `SELECT r.id, r.alumni_id AS alumniId, r.status
       FROM mentorship_requests r
       JOIN users s ON s.id = r.student_id
       WHERE s.email = ? AND r.status = 'pending'
       ORDER BY r.id LIMIT 1`,
      [seededStudentEmail]
    );
    assert.equal(existingRequests.length, 1);

    const existingRequest = existingRequests[0];
    const mentorProfile = await request(`/api/mentorship/mentors/${existingRequest.alumniId}`, {
      cookie: demoStudent.cookie
    });
    assert.equal(mentorProfile.response.status, 200);
    assert.equal(mentorProfile.result.mentor.existingRequestStatus, "pending");

    const duplicateRequest = await request("/api/mentorship/requests", {
      method: "POST",
      cookie: demoStudent.cookie,
      body: {
        alumniId: existingRequest.alumniId,
        message: "I would appreciate advice about preparing for a software career."
      }
    });
    assert.equal(duplicateRequest.response.status, 409);
    const mentorName = `${mentorProfile.result.mentor.firstName} ${mentorProfile.result.mentor.lastName}`;
    assert.equal(
      duplicateRequest.result.error,
      `You already have a pending mentorship request with ${mentorName}.`
    );
    const [preservedRequests] = await pool.execute(
      "SELECT id, alumni_id AS alumniId, status FROM mentorship_requests WHERE id = ?",
      [existingRequest.id]
    );
    assert.deepEqual(preservedRequests, existingRequests);
  }

  const studentOne = await register(
    "student",
    studentOneEmail,
    "Mentorship Student One",
    "Computer Engineering",
    2028
  );
  const studentTwo = await register(
    "student",
    studentTwoEmail,
    "Mentorship Student Two",
    "Information Technology",
    2029
  );
  const alumniOne = await register(
    "alumni",
    alumniOneEmail,
    "Mentorship Alumni One",
    "Computer Engineering",
    2019,
    {
      company: "Mentor Systems",
      jobTitle: "Senior Software Engineer"
    }
  );
  const alumniTwo = await register(
    "alumni",
    alumniTwoEmail,
    "Mentorship Alumni Two",
    "Information Technology",
    2018,
    {
      company: "Career Analytics",
      jobTitle: "Product Analyst"
    }
  );
  const alumniProfileUpdate = await request("/api/profile/me", {
    method: "PUT",
    cookie: alumniOne.cookie,
    body: {
      name: "Mentorship Alumni One",
      department: "Computer Engineering",
      graduationYear: 2019,
      company: "Mentor Systems",
      jobTitle: "Senior Software Engineer",
      skills: "Node.js, MySQL, System Design"
    }
  });
  assert.equal(alumniProfileUpdate.response.status, 200);

  assert.equal((await request("/api/mentorship/mentors")).response.status, 401);
  const alumniCannotDiscover = await request("/api/mentorship/mentors", { cookie: alumniOne.cookie });
  assert.equal(alumniCannotDiscover.response.status, 403);
  const filteredMentors = await request(
    "/api/mentorship/mentors?skills=Node.js&company=Mentor&department=Computer&graduationYear=2019",
    { cookie: studentOne.cookie }
  );
  assert.equal(filteredMentors.response.status, 200);
  assert.equal(filteredMentors.result.mentors.length, 1);
  assert.equal(filteredMentors.result.mentors[0].company, "Mentor Systems");
  assert.equal(filteredMentors.result.mentors[0].jobTitle, "Senior Software Engineer");
  const invalidYear = await request("/api/mentorship/mentors?graduationYear=not-a-year", {
    cookie: studentOne.cookie
  });
  assert.equal(invalidYear.response.status, 400);

  const mentorProfile = await request(`/api/mentorship/mentors/${alumniOne.result.user.id}`, {
    cookie: studentOne.cookie
  });
  assert.equal(mentorProfile.response.status, 200);
  assert.equal(mentorProfile.result.mentor.firstName, "Mentorship");
  assert.equal(mentorProfile.result.mentor.profileImage, null);

  const invalidMessage = await request("/api/mentorship/requests", {
    method: "POST",
    cookie: studentOne.cookie,
    body: { alumniId: alumniOne.result.user.id, message: "Short" }
  });
  assert.equal(invalidMessage.response.status, 400);

  const requestOne = await request("/api/mentorship/requests", {
    method: "POST",
    cookie: studentOne.cookie,
    body: {
      alumniId: alumniOne.result.user.id,
      message: "I would value your advice on preparing for software engineering roles."
    }
  });
  assert.equal(requestOne.response.status, 201);
  assert.equal(requestOne.result.request.status, "pending");
  const requestOneId = String(requestOne.result.request.id);
  const profileAfterRequest = await request(`/api/mentorship/mentors/${alumniOne.result.user.id}`, {
    cookie: studentOne.cookie
  });
  assert.equal(profileAfterRequest.result.mentor.existingRequestStatus, "pending");

  const duplicate = await request("/api/mentorship/requests", {
    method: "POST",
    cookie: studentOne.cookie,
    body: {
      alumniId: alumniOne.result.user.id,
      message: "I would value more advice about the same career path."
    }
  });
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.result.error, "You already have a pending mentorship request with Mentorship Alumni One.");

  const requestTwo = await request("/api/mentorship/requests", {
    method: "POST",
    cookie: studentTwo.cookie,
    body: {
      alumniId: alumniOne.result.user.id,
      message: "Could you share guidance on building a strong project portfolio?"
    }
  });
  assert.equal(requestTwo.response.status, 201);
  const requestTwoId = String(requestTwo.result.request.id);

  const wrongAlumniUpdate = await request(`/api/mentorship/requests/${requestOneId}`, {
    method: "PATCH",
    cookie: alumniTwo.cookie,
    body: { status: "accepted" }
  });
  assert.equal(wrongAlumniUpdate.response.status, 403);

  const studentCannotDecide = await request(`/api/mentorship/requests/${requestOneId}`, {
    method: "PATCH",
    cookie: studentOne.cookie,
    body: { status: "accepted" }
  });
  assert.equal(studentCannotDecide.response.status, 403);

  const invalidStatus = await request(`/api/mentorship/requests/${requestOneId}`, {
    method: "PATCH",
    cookie: alumniOne.cookie,
    body: { status: "completed" }
  });
  assert.equal(invalidStatus.response.status, 400);

  const received = await request("/api/mentorship/requests/received", { cookie: alumniOne.cookie });
  assert.equal(received.response.status, 200);
  assert.ok(received.result.requests.some((item) => String(item.id) === requestOneId));
  assert.ok(received.result.requests.some((item) => String(item.id) === requestTwoId));
  const unrelatedAlumniRequests = await request("/api/mentorship/requests/received", {
    cookie: alumniTwo.cookie
  });
  assert.equal(unrelatedAlumniRequests.response.status, 200);
  assert.equal(unrelatedAlumniRequests.result.requests.length, 0);

  const accepted = await request(`/api/mentorship/requests/${requestOneId}`, {
    method: "PATCH",
    cookie: alumniOne.cookie,
    body: { status: "accepted" }
  });
  assert.equal(accepted.response.status, 200);
  assert.equal(accepted.result.status, "accepted");

  const connections = await request("/api/mentorship/connections", { cookie: alumniOne.cookie });
  assert.equal(connections.response.status, 200);
  assert.ok(connections.result.connections.some((item) => String(item.id) === requestOneId));

  const duplicateAfterAccept = await request("/api/mentorship/requests", {
    method: "POST",
    cookie: studentOne.cookie,
    body: {
      alumniId: alumniOne.result.user.id,
      message: "I would appreciate another mentorship conversation."
    }
  });
  assert.equal(duplicateAfterAccept.response.status, 409);

  const rejected = await request(`/api/mentorship/requests/${requestTwoId}`, {
    method: "PATCH",
    cookie: alumniOne.cookie,
    body: { status: "rejected" }
  });
  assert.equal(rejected.response.status, 200);
  assert.equal(rejected.result.status, "rejected");

  const reRequest = await request("/api/mentorship/requests", {
    method: "POST",
    cookie: studentTwo.cookie,
    body: {
      alumniId: alumniOne.result.user.id,
      message: "I would welcome a chance to ask about career development."
    }
  });
  assert.equal(reRequest.response.status, 201);
  assert.equal(reRequest.result.request.status, "pending");

  const studentHistory = await request("/api/mentorship/requests/mine", { cookie: studentTwo.cookie });
  assert.equal(studentHistory.response.status, 200);
  assert.ok(studentHistory.result.requests.some((item) => item.status === "rejected"));
  assert.ok(studentHistory.result.requests.some((item) => item.status === "pending"));
  const otherStudentHistory = await request("/api/mentorship/requests/mine", { cookie: studentOne.cookie });
  assert.equal(otherStudentHistory.response.status, 200);
  assert.deepEqual(otherStudentHistory.result.requests.map((item) => String(item.id)), [requestOneId]);

  const adminEmail = process.env.DMCE_TEST_ADMIN_EMAIL;
  const adminPassword = process.env.DMCE_TEST_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const adminLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, password: adminPassword }
    });
    assert.equal(adminLogin.response.status, 200);
    const adminRequests = await request("/api/admin/mentorship/requests", { cookie: adminLogin.cookie });
    assert.equal(adminRequests.response.status, 200);
    assert.ok(adminRequests.result.requests.some((item) => String(item.id) === requestOneId));
    const studentAdminMonitor = await request("/api/admin/mentorship/requests", { cookie: studentOne.cookie });
    assert.equal(studentAdminMonitor.response.status, 403);
    const adminCannotChange = await request(`/api/mentorship/requests/${requestOneId}`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "rejected" }
    });
    assert.equal(adminCannotChange.response.status, 403);

    const adminDashboard = await request("/api/admin/dashboard", { cookie: adminLogin.cookie });
    assert.equal(adminDashboard.response.status, 200);
    assert.ok(Number.isFinite(Number(adminDashboard.result.mentorshipStats.total)));
    assert.ok(Number.isFinite(Number(adminDashboard.result.mentorshipStats.pending)));
  }
});
