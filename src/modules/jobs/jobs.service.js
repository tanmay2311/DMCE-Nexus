const pool = require("../../config/database");

const JOB_TYPES = new Set(["internship", "full_time", "part_time", "contract"]);
const APPLICATION_STATUSES = new Set(["under_review", "shortlisted", "selected", "not_selected"]);
const JOB_STATUSES = new Set(["active", "inactive", "removed"]);
const CURRENCIES = new Set(["INR", "USD", "EUR", "GBP"]);
const MAX_SALARY = 9999999999.99;

class JobsError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function text(value, label, maxLength, { required = true } = {}) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) {
      return "";
    }
    throw new JobsError(400, `${label} must be text.`);
  }
  const clean = value.trim();
  if (required && !clean) {
    throw new JobsError(400, `Enter a ${label.toLowerCase()}.`);
  }
  if (clean.length > maxLength) {
    throw new JobsError(400, `${label} must be no more than ${maxLength} characters.`);
  }
  return clean;
}

function parseDate(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new JobsError(400, "Enter a valid application deadline.");
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    throw new JobsError(400, "Enter a valid application deadline.");
  }
  if (value < new Date().toISOString().slice(0, 10)) {
    throw new JobsError(400, "The application deadline cannot be in the past.");
  }
  return value;
}

function parseSalary(value, label) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_SALARY) {
    throw new JobsError(400, `${label} must be a non-negative amount.`);
  }
  return amount;
}

function validateJob(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new JobsError(400, "Provide valid opportunity details.");
  }
  for (const protectedField of ["id", "postedBy", "posted_by", "status", "ownerId"]) {
    if (Object.hasOwn(body, protectedField)) {
      throw new JobsError(400, "Listing ownership and status are managed by the platform.");
    }
  }

  const title = text(body.title, "Job title", 180);
  const company = text(body.company, "Company", 150);
  const description = text(body.description, "Description", 5000);
  const location = text(body.location, "Location", 150);
  const requiredSkills = text(body.requiredSkills, "Required skills", 1000);
  const jobType = body.jobType;
  if (!JOB_TYPES.has(jobType)) {
    throw new JobsError(400, "Choose a valid opportunity type.");
  }

  const salaryMin = parseSalary(body.salaryMin, "Minimum salary");
  const salaryMax = parseSalary(body.salaryMax, "Maximum salary");
  if ((salaryMin === null) !== (salaryMax === null)) {
    throw new JobsError(400, "Enter both ends of the salary range, or leave both blank.");
  }
  if (salaryMin !== null && salaryMin > salaryMax) {
    throw new JobsError(400, "Minimum salary cannot exceed maximum salary.");
  }
  const currency = body.salaryCurrency || "INR";
  if (!CURRENCIES.has(currency)) {
    throw new JobsError(400, "Choose a supported salary currency.");
  }

  const applicationUrl = text(body.applicationUrl, "Application URL", 2048, { required: false });
  if (applicationUrl) {
    let url;
    try {
      url = new URL(applicationUrl);
    } catch {
      throw new JobsError(400, "Enter a valid application URL.");
    }
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new JobsError(400, "Application links must use HTTP or HTTPS.");
    }
  }

  return {
    title,
    company,
    description,
    location,
    requiredSkills,
    jobType,
    salaryMin,
    salaryMax,
    salaryCurrency: currency,
    applicationDeadline: parseDate(body.applicationDeadline),
    applicationUrl: applicationUrl || null
  };
}

function validateId(value, label = "opportunity") {
  if (typeof value !== "string" || !/^[1-9]\d{0,14}$/.test(value)) {
    throw new JobsError(400, `Choose a valid ${label}.`);
  }
  return value;
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function jobSelect(whereClause, includeApplicationFlag = false) {
  return `SELECT j.id, j.posted_by AS postedBy, j.title, j.company, j.description,
                 j.job_type AS jobType, j.location,
                 j.required_skills AS requiredSkills, j.salary_min AS salaryMin,
                 j.salary_max AS salaryMax, j.salary_currency AS salaryCurrency,
                 j.application_url AS applicationUrl,
                 j.application_deadline AS applicationDeadline, j.status,
                 j.created_at AS createdAt, j.updated_at AS updatedAt,
                 CONCAT(p.first_name, ' ', p.last_name) AS posterName,
                 (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicationsCount
                 ${includeApplicationFlag ? `,
                 EXISTS(SELECT 1 FROM applications mine
                        WHERE mine.job_id = j.id AND mine.student_id = ?) AS hasApplied` : ""}
          FROM jobs j
          LEFT JOIN profiles p ON p.user_id = j.posted_by
          ${whereClause}`;
}

async function listActiveJobs(filters, studentId) {
  const conditions = [
    "j.status IN ('active', 'open')",
    "(j.application_deadline IS NULL OR j.application_deadline >= CURDATE())"
  ];
  const parameters = [];

  const search = text(filters.search || "", "Search", 100, { required: false });
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    conditions.push(
      "(j.title LIKE ? OR j.company LIKE ? OR COALESCE(j.required_skills, '') LIKE ?)"
    );
    parameters.push(pattern, pattern, pattern);
  }

  const location = text(filters.location || "", "Location", 150, { required: false });
  if (location) {
    conditions.push("j.location LIKE ?");
    parameters.push(`%${escapeLike(location)}%`);
  }

  const type = filters.type || "";
  if (type) {
    if (!JOB_TYPES.has(type)) {
      throw new JobsError(400, "Choose a valid opportunity type.");
    }
    conditions.push("j.job_type = ?");
    parameters.push(type);
  }

  const [jobs] = await pool.execute(
    `${jobSelect(`WHERE ${conditions.join(" AND ")}`, true)}
     ORDER BY j.created_at DESC, j.id DESC
     LIMIT 100`,
    [studentId, ...parameters]
  );
  return jobs;
}

async function getActiveJob(jobId, studentId = null) {
  const id = validateId(jobId);
  const [jobs] = await pool.execute(
    `${jobSelect(`WHERE j.id = ?
       AND j.status IN ('active', 'open')
       AND (j.application_deadline IS NULL OR j.application_deadline >= CURDATE())`, true)}
     LIMIT 1`,
    [studentId, id]
  );
  if (!jobs[0]) {
    throw new JobsError(404, "This opportunity is no longer available.");
  }
  return jobs[0];
}

async function listOwnJobs(userId) {
  const [jobs] = await pool.execute(
    `${jobSelect("WHERE j.posted_by = ? AND j.status != 'removed'")}
     ORDER BY j.created_at DESC, j.id DESC`,
    [userId]
  );
  return jobs;
}

async function createJob(userId, body) {
  const job = validateJob(body);
  const [result] = await pool.execute(
    `INSERT INTO jobs
       (posted_by, title, company, description, job_type, location, required_skills,
        salary_min, salary_max, salary_currency, application_url, application_deadline, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      userId,
      job.title,
      job.company,
      job.description,
      job.jobType,
      job.location,
      job.requiredSkills,
      job.salaryMin,
      job.salaryMax,
      job.salaryCurrency,
      job.applicationUrl,
      job.applicationDeadline
    ]
  );
  return getActiveJob(String(result.insertId));
}

async function updateOwnJob(userId, jobId, body) {
  const id = validateId(jobId);
  const job = validateJob(body);
  const [existingJobs] = await pool.execute(
    "SELECT posted_by, status FROM jobs WHERE id = ?",
    [id]
  );
  const existingJob = existingJobs[0];
  if (!existingJob || existingJob.status === "removed") {
    throw new JobsError(404, "Opportunity not found.");
  }
  if (String(existingJob.posted_by) !== String(userId)) {
    throw new JobsError(403, "You can only edit opportunities you created.");
  }

  const [result] = await pool.execute(
    `UPDATE jobs
     SET title = ?, company = ?, description = ?, job_type = ?, location = ?,
         required_skills = ?, salary_min = ?, salary_max = ?, salary_currency = ?,
         application_url = ?, application_deadline = ?
     WHERE id = ? AND posted_by = ? AND status != 'removed'`,
    [
      job.title,
      job.company,
      job.description,
      job.jobType,
      job.location,
      job.requiredSkills,
      job.salaryMin,
      job.salaryMax,
      job.salaryCurrency,
      job.applicationUrl,
      job.applicationDeadline,
      id,
      userId
    ]
  );
  return getActiveJob(id, userId);
}

async function deleteOwnJob(userId, jobId) {
  const id = validateId(jobId);
  const [result] = await pool.execute(
    "DELETE FROM jobs WHERE id = ? AND posted_by = ?",
    [id, userId]
  );
  if (result.affectedRows === 0) {
    const [existing] = await pool.execute("SELECT id FROM jobs WHERE id = ?", [id]);
    if (!existing[0]) {
      throw new JobsError(404, "Opportunity not found.");
    }
    throw new JobsError(403, "You can only delete opportunities you created.");
  }
}

async function applyToJob(studentId, jobId, body) {
  const id = validateId(jobId);
  const coverLetter = text(body && body.coverLetter, "Cover letter", 3000, { required: false });
  await getActiveJob(id);
  try {
    const [result] = await pool.execute(
      `INSERT INTO applications (job_id, student_id, cover_letter)
       VALUES (?, ?, ?)`,
      [id, studentId, coverLetter || null]
    );
    return { id: result.insertId, status: "under_review" };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      throw new JobsError(409, "You have already applied for this opportunity.");
    }
    throw error;
  }
}

async function listMyApplications(studentId) {
  const [applications] = await pool.execute(
    `SELECT a.id AS applicationId, a.status AS applicationStatus,
            a.cover_letter AS coverLetter, a.applied_at AS appliedAt,
            j.id AS jobId, j.title, j.company, j.location, j.job_type AS jobType,
            j.status AS jobStatus, j.application_deadline AS applicationDeadline,
            CONCAT(p.first_name, ' ', p.last_name) AS posterName
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     LEFT JOIN profiles p ON p.user_id = j.posted_by
     WHERE a.student_id = ?
     ORDER BY a.applied_at DESC, a.id DESC`,
    [studentId]
  );
  return applications;
}

async function listApplicants(user, jobId) {
  const id = validateId(jobId);
  const [jobs] = await pool.execute(
    "SELECT id, posted_by FROM jobs WHERE id = ?",
    [id]
  );
  if (!jobs[0]) {
    throw new JobsError(404, "Opportunity not found.");
  }
  if (user.role !== "admin" && String(jobs[0].posted_by) !== String(user.id)) {
    throw new JobsError(403, "You can only view applicants for your own opportunities.");
  }
  const [applicants] = await pool.execute(
    `SELECT a.id AS applicationId, a.status AS applicationStatus,
            a.cover_letter AS coverLetter, a.applied_at AS appliedAt,
            u.id AS studentId, u.email,
            p.first_name AS firstName, p.last_name AS lastName,
            p.department, p.graduation_year AS graduationYear,
            p.location, p.bio, p.skills
     FROM applications a
     JOIN users u ON u.id = a.student_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE a.job_id = ?
     ORDER BY a.applied_at DESC, a.id DESC`,
    [id]
  );
  return applicants;
}

async function updateApplicationStatus(user, jobId, applicationId, status) {
  const id = validateId(jobId);
  const appId = validateId(applicationId, "application");
  if (!APPLICATION_STATUSES.has(status)) {
    throw new JobsError(400, "Choose a valid application status.");
  }

  const [jobs] = await pool.execute(
    "SELECT posted_by FROM jobs WHERE id = ?",
    [id]
  );
  if (!jobs[0]) {
    throw new JobsError(404, "Opportunity not found.");
  }
  if (user.role !== "admin" && String(jobs[0].posted_by) !== String(user.id)) {
    throw new JobsError(403, "You can only manage applications for your own opportunities.");
  }
  const [result] = await pool.execute(
    "UPDATE applications SET status = ? WHERE id = ? AND job_id = ?",
    [status, appId, id]
  );
  if (!result.affectedRows) {
    const [applications] = await pool.execute(
      "SELECT id FROM applications WHERE id = ? AND job_id = ?",
      [appId, id]
    );
    if (!applications[0]) {
      throw new JobsError(404, "Application not found.");
    }
  }
  return { applicationId: appId, status };
}

async function listAdminJobs() {
  const [jobs] = await pool.execute(
    `${jobSelect("")}
     ORDER BY j.created_at DESC, j.id DESC`
  );
  return jobs;
}

async function setAdminJobStatus(jobId, status) {
  const id = validateId(jobId);
  if (!JOB_STATUSES.has(status)) {
    throw new JobsError(400, "Choose active, inactive, or removed as the listing status.");
  }
  const [result] = await pool.execute(
    "UPDATE jobs SET status = ? WHERE id = ?",
    [status, id]
  );
  if (!result.affectedRows) {
    const [jobs] = await pool.execute("SELECT id FROM jobs WHERE id = ?", [id]);
    if (!jobs[0]) {
      throw new JobsError(404, "Opportunity not found.");
    }
  }
  return { id, status };
}

async function deleteAdminJob(jobId) {
  const id = validateId(jobId);
  const [result] = await pool.execute("DELETE FROM jobs WHERE id = ?", [id]);
  if (!result.affectedRows) {
    throw new JobsError(404, "Opportunity not found.");
  }
}

module.exports = {
  JobsError,
  applyToJob,
  createJob,
  deleteAdminJob,
  deleteOwnJob,
  getActiveJob,
  listActiveJobs,
  listAdminJobs,
  listApplicants,
  listMyApplications,
  listOwnJobs,
  setAdminJobStatus,
  updateApplicationStatus,
  updateOwnJob
};
