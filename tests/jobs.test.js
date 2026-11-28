require("dotenv").config();

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const pool = require("../src/config/database");

const password = "JobsTestPass123!";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const alumniEmail = `jobs-alumni-${suffix}@example.test`;
const otherAlumniEmail = `jobs-other-alumni-${suffix}@example.test`;
const studentEmail = `jobs-student-${suffix}@example.test`;
const sessionIds = new Set();
let ownedJobId;
let adminOnlyJobId;
let studentId;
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
  const result = await request(`/api/auth/register/${role}`, {
    method: "POST",
    body: { email, password, ...fields }
  });
  assert.equal(result.response.status, 201);
  return result;
}

function alumniDetails(email, name) {
  return {
    name,
    email,
    password,
    department: "Computer Engineering",
    graduationYear: 2018,
    company: "Network Systems",
    jobTitle: "Engineering Lead"
  };
}

function jobDetails(overrides = {}) {
  return {
    title: "Platform Engineer Intern",
    company: "DMCE Network Labs",
    description: "Contribute to reliable web services alongside an experienced engineering team.",
    location: "Navi Mumbai",
    jobType: "internship",
    requiredSkills: "JavaScript, Node.js, SQL",
    salaryMin: "12000",
    salaryMax: "18000",
    salaryCurrency: "INR",
    applicationDeadline: "2027-12-31",
    applicationUrl: "https://careers.example.test/platform-intern",
    ...overrides
  };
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
  await pool.execute(
    `DELETE FROM jobs
     WHERE posted_by IN (
       SELECT id FROM users WHERE email IN (?, ?, ?)
     )`,
    [alumniEmail, otherAlumniEmail, studentEmail]
  );
  await pool.execute(
    "DELETE FROM users WHERE email IN (?, ?, ?)",
    [alumniEmail, otherAlumniEmail, studentEmail]
  );
  if (adminOnlyJobId) {
    await pool.execute("DELETE FROM jobs WHERE id = ?", [adminOnlyJobId]);
  }
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await app.locals.sessionStore.close();
  await pool.end();
});

test("alumni listing management, student applications, and admin moderation", async () => {
  const otherAlumni = await register(
    "alumni",
    otherAlumniEmail,
    alumniDetails(otherAlumniEmail, "Other Alumni")
  );
  const alumni = await register(
    "alumni",
    alumniEmail,
    alumniDetails(alumniEmail, "Opportunity Alumni")
  );
  const student = await register("student", studentEmail, {
    name: "Opportunity Student",
    department: "Information Technology",
    graduationYear: 2028
  });
  studentId = student.result.user.id;

  const forbiddenStudentListing = await request("/api/jobs", {
    method: "POST",
    cookie: student.cookie,
    body: jobDetails()
  });
  assert.equal(forbiddenStudentListing.response.status, 403);

  const created = await request("/api/jobs", {
    method: "POST",
    cookie: alumni.cookie,
    body: jobDetails()
  });
  assert.equal(created.response.status, 201);
  ownedJobId = String(created.result.job.id);
  assert.equal(created.result.job.status, "active");
  assert.equal(created.result.job.requiredSkills, "JavaScript, Node.js, SQL");
  assert.equal(created.result.job.applicationDeadline, "2027-12-31");

  const adminOnlyListing = await request("/api/jobs", {
    method: "POST",
    cookie: alumni.cookie,
    body: jobDetails({ title: "Admin moderation sample", applicationUrl: "" })
  });
  assert.equal(adminOnlyListing.response.status, 201);
  adminOnlyJobId = String(adminOnlyListing.result.job.id);

  const noSalaryListing = await request("/api/jobs", {
    method: "POST",
    cookie: alumni.cookie,
    body: jobDetails({ title: "Salary-free listing", salaryMin: "", salaryMax: "", applicationUrl: "" })
  });
  assert.equal(noSalaryListing.response.status, 201);
  assert.equal(noSalaryListing.result.job.salaryMin, null);
  await request(`/api/jobs/${noSalaryListing.result.job.id}`, {
    method: "DELETE",
    cookie: alumni.cookie
  });

  const invalidSalary = await request("/api/jobs", {
    method: "POST",
    cookie: alumni.cookie,
    body: jobDetails({ salaryMin: "20000", salaryMax: "10000" })
  });
  assert.equal(invalidSalary.response.status, 400);

  const ownJobs = await request("/api/jobs/mine/listings", { cookie: alumni.cookie });
  assert.equal(ownJobs.response.status, 200);
  assert.ok(ownJobs.result.jobs.some((job) => String(job.id) === ownedJobId));

  const wrongOwnerEdit = await request(`/api/jobs/${ownedJobId}`, {
    method: "PUT",
    cookie: otherAlumni.cookie,
    body: jobDetails({ title: "Attempted ownership edit" })
  });
  assert.equal(wrongOwnerEdit.response.status, 403);
  const wrongOwnerDelete = await request(`/api/jobs/${ownedJobId}`, {
    method: "DELETE",
    cookie: otherAlumni.cookie
  });
  assert.equal(wrongOwnerDelete.response.status, 403);

  const unchangedEdit = await request(`/api/jobs/${ownedJobId}`, {
    method: "PUT",
    cookie: alumni.cookie,
    body: jobDetails()
  });
  assert.equal(unchangedEdit.response.status, 200);
  assert.equal(unchangedEdit.result.job.applicationDeadline, "2027-12-31");

  const updated = await request(`/api/jobs/${ownedJobId}`, {
    method: "PUT",
    cookie: alumni.cookie,
    body: jobDetails({
      title: "Associate Platform Engineer",
      location: "Remote",
      jobType: "full_time",
      salaryMin: "",
      salaryMax: "",
      applicationUrl: ""
    })
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.result.job.title, "Associate Platform Engineer");
  assert.equal(updated.result.job.location, "Remote");

  const browseAll = await request("/api/jobs", { cookie: student.cookie });
  assert.equal(browseAll.response.status, 200);
  assert.ok(browseAll.result.jobs.some((job) => String(job.id) === ownedJobId));

  const searchResults = await request(
    `/api/jobs?search=${encodeURIComponent("Associate Platform")}&location=Remote&type=full_time`,
    { cookie: student.cookie }
  );
  assert.equal(searchResults.response.status, 200);
  assert.deepEqual(searchResults.result.jobs.map((job) => String(job.id)), [ownedJobId]);
  const skillsSearch = await request("/api/jobs?search=JavaScript", { cookie: student.cookie });
  assert.equal(skillsSearch.response.status, 200);
  assert.ok(skillsSearch.result.jobs.some((job) => String(job.id) === ownedJobId));
  const badFilter = await request("/api/jobs?type=nonexistent", { cookie: student.cookie });
  assert.equal(badFilter.response.status, 400);

  const details = await request(`/api/jobs/${ownedJobId}`, { cookie: student.cookie });
  assert.equal(details.response.status, 200);
  assert.equal(details.result.job.description, jobDetails().description);

  const application = await request(`/api/jobs/${ownedJobId}/applications`, {
    method: "POST",
    cookie: student.cookie,
    body: { coverLetter: "I am excited to build reliable services with your team." }
  });
  assert.equal(application.response.status, 201);
  assert.equal(application.result.application.status, "under_review");

  const duplicateApplication = await request(`/api/jobs/${ownedJobId}/applications`, {
    method: "POST",
    cookie: student.cookie,
    body: { coverLetter: "A duplicate application." }
  });
  assert.equal(duplicateApplication.response.status, 409);

  const applicationHistory = await request("/api/jobs/mine/applications", {
    cookie: student.cookie
  });
  assert.equal(applicationHistory.response.status, 200);
  assert.ok(applicationHistory.result.applications.some((item) => String(item.jobId) === ownedJobId));
  const historyAfterRefresh = await request("/api/jobs/mine/applications", {
    cookie: student.cookie
  });
  assert.equal(historyAfterRefresh.result.applications[0].coverLetter, "I am excited to build reliable services with your team.");

  const otherOwnerApplicants = await request(`/api/jobs/${ownedJobId}/applicants`, {
    cookie: otherAlumni.cookie
  });
  assert.equal(otherOwnerApplicants.response.status, 403);
  const applicants = await request(`/api/jobs/${ownedJobId}/applicants`, {
    cookie: alumni.cookie
  });
  assert.equal(applicants.response.status, 200);
  assert.equal(applicants.result.applicants[0].email, studentEmail);
  assert.equal(applicants.result.applicants[0].coverLetter, "I am excited to build reliable services with your team.");

  const statusChange = await request(
    `/api/jobs/${ownedJobId}/applications/${application.result.application.id}/status`,
    {
      method: "PATCH",
      cookie: alumni.cookie,
      body: { status: "shortlisted" }
    }
  );
  assert.equal(statusChange.response.status, 200);
  const updatedHistory = await request("/api/jobs/mine/applications", { cookie: student.cookie });
  assert.equal(updatedHistory.result.applications[0].applicationStatus, "shortlisted");

  const studentCannotSeeAnotherApplicantsList = await request("/api/jobs/mine/listings", {
    cookie: student.cookie
  });
  assert.equal(studentCannotSeeAnotherApplicantsList.response.status, 403);

  const adminEmail = process.env.DMCE_TEST_ADMIN_EMAIL;
  const adminPassword = process.env.DMCE_TEST_ADMIN_PASSWORD;
  let adminLogin;
  if (adminEmail && adminPassword) {
    adminLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: adminEmail, password: adminPassword }
    });
    assert.equal(adminLogin.response.status, 200);
    const adminJobs = await request("/api/admin/jobs", { cookie: adminLogin.cookie });
    assert.equal(adminJobs.response.status, 200);
    assert.ok(adminJobs.result.jobs.some((job) => String(job.id) === ownedJobId));

    const adminDashboard = await request("/api/admin/dashboard", { cookie: adminLogin.cookie });
    assert.ok(Number.isFinite(Number(adminDashboard.result.totals.active_opportunities)));
    assert.ok(Number.isFinite(Number(adminDashboard.result.totals.total_applications)));
    assert.ok(Array.isArray(adminDashboard.result.recentJobActivity));

    const deactivated = await request(`/api/admin/jobs/${ownedJobId}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "inactive" }
    });
    assert.equal(deactivated.response.status, 200);
    const hiddenListing = await request(`/api/jobs/${ownedJobId}`, { cookie: student.cookie });
    assert.equal(hiddenListing.response.status, 404);
    const inactiveListings = await request("/api/jobs", { cookie: student.cookie });
    assert.ok(!inactiveListings.result.jobs.some((job) => String(job.id) === ownedJobId));

    const reactivate = await request(`/api/admin/jobs/${ownedJobId}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "active" }
    });
    assert.equal(reactivate.response.status, 200);

    const adminRemoved = await request(`/api/admin/jobs/${adminOnlyJobId}/status`, {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: { status: "removed" }
    });
    assert.equal(adminRemoved.response.status, 200);
    const removedListing = await request(`/api/jobs/${adminOnlyJobId}`, { cookie: student.cookie });
    assert.equal(removedListing.response.status, 404);
  }

  const deletedOwnJob = await request(`/api/jobs/${ownedJobId}`, {
    method: "DELETE",
    cookie: alumni.cookie
  });
  assert.equal(deletedOwnJob.response.status, 200);
  const [persistedRows] = await pool.execute("SELECT COUNT(*) AS count FROM jobs WHERE id = ?", [ownedJobId]);
  assert.equal(persistedRows[0].count, 0);
  const [cascadedApplications] = await pool.execute(
    "SELECT COUNT(*) AS count FROM applications WHERE job_id = ? AND student_id = ?",
    [ownedJobId, studentId]
  );
  assert.equal(cascadedApplications[0].count, 0);

  if (adminLogin) {
    const adminDeleted = await request(`/api/admin/jobs/${adminOnlyJobId}`, {
      method: "DELETE",
      cookie: adminLogin.cookie
    });
    assert.equal(adminDeleted.response.status, 200);
    adminOnlyJobId = null;
  }
});
