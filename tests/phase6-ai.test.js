require("dotenv").config();

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const pool = require("../src/config/database");

const password = "Phase6TestPassword123!";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const userIds = new Set();
const sessionIds = new Set();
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

async function register(role, name, department, graduationYear, extra = {}) {
  const created = await request(`/api/auth/register/${role}`, {
    method: "POST",
    body: {
      name,
      email: `phase6-${name.toLowerCase().replace(/\s+/g, "-")}-${suffix}@example.test`,
      password,
      department,
      graduationYear,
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
      `DELETE FROM student_career_preferences WHERE student_id IN (${placeholders})`,
      ids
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

test("local assistant is role-aware, privacy-safe, and uses live public listings", async () => {
  const student = await register(
    "student",
    "Phase6 Student",
    "Computer Engineering",
    2028
  );
  const alumni = await register(
    "alumni",
    "Phase6 Alumni",
    "Computer Engineering",
    2019,
    { company: "Innovation Labs", jobTitle: "Backend Engineer" }
  );
  const profileUpdate = await request("/api/profile/me", {
    method: "PUT",
    cookie: alumni.cookie,
    body: {
      name: "Phase6 Alumni",
      department: "Computer Engineering",
      graduationYear: 2019,
      company: "Innovation Labs",
      jobTitle: "Backend Engineer",
      bio: "DMCE alum building backend services for software platforms.",
      skills: "Node JS, MySQL, System Design"
    }
  });
  assert.equal(profileUpdate.response.status, 200);

  assert.equal((await request("/api/assistant/chat", {
    method: "POST",
    body: { message: "How do I find an internship?" }
  })).response.status, 401);

  const opportunities = await request("/api/assistant/chat", {
    method: "POST",
    cookie: student.cookie,
    body: { message: "How do I find an internship?" }
  });
  assert.equal(opportunities.response.status, 200);
  assert.match(opportunities.result.answer, /Browse current jobs and internships/);
  assert.ok(Array.isArray(opportunities.result.opportunities));
  assert.ok(opportunities.result.opportunities.length <= 3);
  assert.ok(opportunities.result.opportunities.every((job) =>
    job.title && job.company && job.href.startsWith("/opportunity.html?")
  ));
  assert.doesNotMatch(JSON.stringify(opportunities.result), /password_hash|session_secret|example\.test/i);

  const mentors = await request("/api/assistant/chat", {
    method: "POST",
    cookie: student.cookie,
    body: { message: "How can I discover alumni mentors?" }
  });
  assert.equal(mentors.response.status, 200);
  assert.match(mentors.result.answer, /public alumni profiles/);
  const [publicMentorRows] = await pool.execute(
    `SELECT u.id, CONCAT(p.first_name, ' ', p.last_name) AS name,
            p.current_position AS jobTitle, p.company, p.department
     FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.role = 'alumni' AND u.status = 'active' AND p.is_public = TRUE
     ORDER BY p.first_name, p.last_name, u.id
     LIMIT 3`
  );
  assert.deepEqual(
    mentors.result.mentors,
    publicMentorRows.map((mentor) => ({
      ...mentor,
      href: `/mentor-profile.html?id=${encodeURIComponent(mentor.id)}`
    }))
  );
  assert.doesNotMatch(JSON.stringify(mentors.result), /email|password|session/i);

  const privateQuestion = await request("/api/assistant/chat", {
    method: "POST",
    cookie: student.cookie,
    body: { message: `What is my password ${password}?` }
  });
  assert.equal(privateQuestion.response.status, 200);
  assert.match(privateQuestion.result.answer, /can't access or disclose/);
  assert.doesNotMatch(privateQuestion.result.answer, new RegExp(password));

  const irrelevant = await request("/api/assistant/chat", {
    method: "POST",
    cookie: student.cookie,
    body: { message: "What is the weather tomorrow?" }
  });
  assert.equal(irrelevant.response.status, 200);
  assert.match(irrelevant.result.answer, /I can help with opportunities/);

  const emptyMessage = await request("/api/assistant/chat", {
    method: "POST",
    cookie: student.cookie,
    body: { message: "   " }
  });
  assert.equal(emptyMessage.response.status, 400);
  const longMessage = await request("/api/assistant/chat", {
    method: "POST",
    cookie: student.cookie,
    body: { message: "x".repeat(501) }
  });
  assert.equal(longMessage.response.status, 400);

  const alumniHelp = await request("/api/assistant/chat", {
    method: "POST",
    cookie: alumni.cookie,
    body: { message: "How do I review mentorship requests?" }
  });
  assert.equal(alumniHelp.response.status, 200);
  assert.match(alumniHelp.result.answer, /Review student requests/);
  assert.equal(alumniHelp.result.links[0].href, "/manage-mentorship.html");

  const adminEmail = process.env.DMCE_TEST_ADMIN_EMAIL;
  const adminPassword = process.env.DMCE_TEST_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const admin = await request("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, password: adminPassword }
    });
    assert.equal(admin.response.status, 200);
    const adminAssistant = await request("/api/assistant/chat", {
      method: "POST",
      cookie: admin.cookie,
      body: { message: "How do I use the platform?" }
    });
    assert.equal(adminAssistant.response.status, 403);
  }
});

test("student preferences persist and rank only eligible public alumni profiles", async () => {
  const student = await register(
    "student",
    "Matching Student",
    "Computer Engineering",
    2028
  );
  const matchedAlumni = await register(
    "alumni",
    "Matching Alumni",
    "Computer Engineering",
    2019,
    { company: "Innovation Labs", jobTitle: "Backend Engineer" }
  );
  const missingSkillsAlumni = await register(
    "alumni",
    "Profile Limited Alumni",
    "Computer Engineering",
    2020,
    { company: "DMCE Community", jobTitle: "Project Consultant" }
  );
  const unmatchedAlumni = await register(
    "alumni",
    "Unrelated Alumni",
    "Civil Engineering",
    2021,
    { company: "Construction Group", jobTitle: "Site Engineer" }
  );

  for (const { cookie, name, department, graduationYear, company, jobTitle, bio, skills } of [
    {
      cookie: matchedAlumni.cookie,
      name: "Matching Alumni",
      department: "Computer Engineering",
      graduationYear: 2019,
      company: "Innovation Labs",
      jobTitle: "Backend Engineer",
      bio: "DMCE alum building backend services for software platforms.",
      skills: "Node.js, MySQL, System Design"
    },
    {
      cookie: missingSkillsAlumni.cookie,
      name: "Profile Limited Alumni",
      department: "Computer Engineering",
      graduationYear: 2020,
      company: "DMCE Community",
      jobTitle: "Project Consultant",
      bio: "",
      skills: ""
    },
    {
      cookie: unmatchedAlumni.cookie,
      name: "Unrelated Alumni",
      department: "Civil Engineering",
      graduationYear: 2021,
      company: "Construction Group",
      jobTitle: "Site Engineer",
      bio: "",
      skills: "Construction Management"
    }
  ]) {
    const profile = await request("/api/profile/me", {
      method: "PUT",
      cookie,
      body: { name, department, graduationYear, company, jobTitle, bio, skills }
    });
    assert.equal(profile.response.status, 200);
  }

  const noSavedPreferences = await request("/api/career-mentor/preferences", {
    cookie: student.cookie
  });
  assert.equal(noSavedPreferences.response.status, 200);
  assert.equal(noSavedPreferences.result.hasSavedPreferences, false);
  assert.equal(noSavedPreferences.result.preferences.skills, "");

  const preferences = {
    skills: "Node.js, MySQL, NODE JS",
    careerInterests: "backend development",
    preferredIndustry: "software",
    careerGoal: "Become a backend engineer",
    preferredTechnologies: "Node JS"
  };
  const saved = await request("/api/career-mentor/preferences", {
    method: "PUT",
    cookie: student.cookie,
    body: preferences
  });
  assert.equal(saved.response.status, 200);
  assert.equal(saved.result.hasSavedPreferences, true);
  assert.equal(saved.result.preferences.skills, preferences.skills);

  const loaded = await request("/api/career-mentor/preferences", {
    cookie: student.cookie
  });
  assert.deepEqual(loaded.result.preferences, preferences);

  const recommendations = await request("/api/career-mentor/recommendations", {
    method: "POST",
    cookie: student.cookie
  });
  assert.equal(recommendations.response.status, 200);
  assert.equal(recommendations.result.matchingMethod, "profile_based");
  assert.equal(
    Object.values(recommendations.result.weights).reduce((total, value) => total + value, 0),
    100
  );
  const ranked = recommendations.result.recommendations;
  assert.ok(ranked.length >= 2);
  assert.equal(ranked[0].id, matchedAlumni.result.user.id);
  assert.equal(ranked[0].matchScore, 85);
  assert.deepEqual(ranked[0].matchBreakdown, {
    skills: 30,
    careerInterests: 10,
    preferredIndustry: 15,
    department: 10,
    careerGoal: 10,
    preferredTechnologies: 5,
    alumniExperience: 5
  });
  assert.equal(
    Object.values(ranked[0].matchBreakdown).reduce((total, value) => total + value, 0),
    ranked[0].matchScore
  );
  assert.deepEqual(ranked[0].reasons.slice(0, 2), [
    "Shared skills: Node.js, MySQL.",
    "Career interests overlap: backend."
  ]);
  assert.ok(ranked.some((mentor) =>
    mentor.id === missingSkillsAlumni.result.user.id && mentor.skills === null
  ));
  assert.ok(ranked.every((mentor, index) =>
    index === 0 || ranked[index - 1].matchScore >= mentor.matchScore
  ));
  assert.ok(!ranked.some((mentor) => mentor.id === unmatchedAlumni.result.user.id));
  assert.ok(ranked.every((mentor) =>
    mentor.id !== student.result.user.id &&
    !Object.hasOwn(mentor, "email") &&
    !Object.hasOwn(mentor, "password_hash")
  ));

  const invalidPreference = await request("/api/career-mentor/preferences", {
    method: "PUT",
    cookie: student.cookie,
    body: { skills: 7 }
  });
  assert.equal(invalidPreference.response.status, 400);
  const protectedPreference = await request("/api/career-mentor/preferences", {
    method: "PUT",
    cookie: student.cookie,
    body: { ...preferences, studentId: unmatchedAlumni.result.user.id }
  });
  assert.equal(protectedPreference.response.status, 400);

  assert.equal((await request("/api/career-mentor/preferences")).response.status, 401);
  assert.equal((await request("/api/career-mentor/preferences", {
    cookie: matchedAlumni.cookie
  })).response.status, 403);

  const emptyStudent = await register(
    "student",
    "No Preferences Student",
    "Marine Engineering",
    2028
  );
  const emptyRecommendations = await request("/api/career-mentor/recommendations", {
    method: "POST",
    cookie: emptyStudent.cookie
  });
  assert.equal(emptyRecommendations.response.status, 200);
  assert.equal(emptyRecommendations.result.recommendations.length, 0);
  assert.match(emptyRecommendations.result.message, /Add skills, interests/);
});
