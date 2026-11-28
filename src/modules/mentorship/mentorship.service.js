const pool = require("../../config/database");

const REQUEST_STATUSES = new Set(["accepted", "rejected"]);

class MentorshipError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function validateId(value, label) {
  const normalized = Number.isSafeInteger(value) && value > 0 ? String(value) : value;
  if (typeof normalized !== "string" || !/^[1-9]\d{0,14}$/.test(normalized)) {
    throw new MentorshipError(400, `Choose a valid ${label}.`);
  }
  return normalized;
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function filterText(value, label, maxLength) {
  if (value === undefined || value === null || value === "") {
    return "";
  }
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new MentorshipError(400, `Enter a valid ${label}.`);
  }
  return value.trim();
}

function mentorSelect(whereClause = "") {
  return `SELECT u.id,
                 p.first_name AS firstName, p.last_name AS lastName,
                 p.department, p.graduation_year AS graduationYear,
                 p.current_position AS jobTitle, p.company, p.location,
                 p.skills, p.bio, NULL AS profileImage
          FROM users u
          JOIN profiles p ON p.user_id = u.id
          ${whereClause}`;
}

async function listMentors(filters) {
  const conditions = ["u.role = 'alumni'", "u.status = 'active'", "p.is_public = TRUE"];
  const parameters = [];
  const search = filterText(filters.search, "search term", 100);
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    conditions.push(
      "(CONCAT_WS(' ', p.first_name, p.last_name) LIKE ? OR COALESCE(p.skills, '') LIKE ? OR COALESCE(p.company, '') LIKE ? OR p.department LIKE ?)"
    );
    parameters.push(pattern, pattern, pattern, pattern);
  }
  for (const [key, column, label] of [
    ["skills", "p.skills", "skills filter"],
    ["company", "p.company", "company filter"],
    ["department", "p.department", "department filter"]
  ]) {
    const value = filterText(filters[key], label, 100);
    if (value) {
      conditions.push(`${column} LIKE ?`);
      parameters.push(`%${escapeLike(value)}%`);
    }
  }

  if (filters.graduationYear !== undefined && filters.graduationYear !== "") {
    const year = Number(filters.graduationYear);
    if (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 10) {
      throw new MentorshipError(400, "Enter a valid graduation year.");
    }
    conditions.push("p.graduation_year = ?");
    parameters.push(year);
  }

  const [mentors] = await pool.execute(
    `${mentorSelect(`WHERE ${conditions.join(" AND ")}`)}
     ORDER BY p.first_name, p.last_name, u.id
     LIMIT 100`,
    parameters
  );
  return mentors;
}

async function getMentor(alumniIdInput, studentId) {
  const alumniId = validateId(alumniIdInput, "alumnus");
  const [mentors] = await pool.execute(
    `${mentorSelect("WHERE u.id = ? AND u.role = 'alumni' AND u.status = 'active' AND p.is_public = TRUE")}
     LIMIT 1`,
    [alumniId]
  );
  if (!mentors[0]) {
    throw new MentorshipError(404, "This alumni profile is not available.");
  }
  const [requests] = await pool.execute(
    `SELECT status FROM mentorship_requests
     WHERE student_id = ? AND alumni_id = ?
       AND status IN ('pending', 'accepted', 'requested')
     ORDER BY updated_at DESC, id DESC
     LIMIT 1`,
    [studentId, alumniId]
  );
  const request = requests[0];
  return {
    ...mentors[0],
    existingRequestStatus: request
      ? request.status === "requested" ? "pending" : request.status
      : null
  };
}

async function createRequest(studentId, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new MentorshipError(400, "Provide valid mentorship request details.");
  }
  const alumniId = validateId(body.alumniId, "alumnus");
  if (String(studentId) === alumniId) {
    throw new MentorshipError(400, "You cannot request mentorship from your own account.");
  }
  if (typeof body.message !== "string") {
    throw new MentorshipError(400, "Add a personal message for your mentor.");
  }
  const message = body.message.trim();
  if (message.length < 10 || message.length > 1000) {
    throw new MentorshipError(400, "Your message must be between 10 and 1,000 characters.");
  }

  const [alumni] = await pool.execute(
    `SELECT u.id FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.role = 'alumni' AND u.status = 'active' AND p.is_public = TRUE`,
    [alumniId]
  );
  if (!alumni[0]) {
    throw new MentorshipError(404, "This alumni profile is not available.");
  }

  try {
    const [result] = await pool.execute(
      `INSERT INTO mentorship_requests (student_id, alumni_id, message, status)
       VALUES (?, ?, ?, 'pending')`,
      [studentId, alumniId, message]
    );
    return { id: result.insertId, alumniId, message, status: "pending" };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const [existing] = await pool.execute(
        `SELECT r.status, p.first_name AS firstName, p.last_name AS lastName
         FROM mentorship_requests r
         JOIN profiles p ON p.user_id = r.alumni_id
         WHERE r.student_id = ? AND r.alumni_id = ?
           AND r.status IN ('pending', 'accepted', 'requested')
         ORDER BY r.updated_at DESC, r.id DESC
         LIMIT 1`,
        [studentId, alumniId]
      );
      if (existing[0]) {
        const status = ["pending", "requested"].includes(existing[0].status) ? "pending" : "accepted";
        const name = `${existing[0].firstName} ${existing[0].lastName}`.trim();
        throw new MentorshipError(
          409,
          `You already have a ${status} mentorship request with ${name}.`
        );
      }
      throw new MentorshipError(409, "A mentorship request already exists for this alumnus.");
    }
    throw error;
  }
}

async function listStudentRequests(studentId) {
  const [requests] = await pool.execute(
    `SELECT r.id, r.alumni_id AS alumniId, r.message, r.status,
            r.created_at AS createdAt, r.updated_at AS updatedAt,
            p.first_name AS firstName, p.last_name AS lastName,
            p.department, p.graduation_year AS graduationYear,
            p.current_position AS jobTitle, p.company, p.location,
            p.skills, p.bio, NULL AS profileImage
     FROM mentorship_requests r
     JOIN users u ON u.id = r.alumni_id
     LEFT JOIN profiles p ON p.user_id = r.alumni_id
     WHERE r.student_id = ?
     ORDER BY r.created_at DESC, r.id DESC`,
    [studentId]
  );
  return requests.map((request) => ({
    ...request,
    status: request.status === "requested" ? "pending" : request.status === "declined" ? "rejected" : request.status
  }));
}

async function listAlumniRequests(alumniId) {
  const [requests] = await pool.execute(
    `SELECT r.id, r.student_id AS studentId, r.message, r.status,
            r.created_at AS createdAt, r.updated_at AS updatedAt,
            p.first_name AS firstName, p.last_name AS lastName,
            p.department, p.graduation_year AS graduationYear,
            p.current_position AS jobTitle, p.company, p.location,
            p.skills, p.bio
     FROM mentorship_requests r
     JOIN users u ON u.id = r.student_id
     LEFT JOIN profiles p ON p.user_id = r.student_id
     WHERE r.alumni_id = ?
     ORDER BY FIELD(r.status, 'pending', 'requested', 'accepted', 'completed', 'rejected', 'declined'),
              r.created_at DESC, r.id DESC`,
    [alumniId]
  );
  return requests.map((request) => ({
    ...request,
    status: request.status === "requested" ? "pending" : request.status === "declined" ? "rejected" : request.status
  }));
}

async function listAlumniConnections(alumniId) {
  const requests = await listAlumniRequests(alumniId);
  return requests.filter((request) => request.status === "accepted");
}

async function updateRequest(alumniId, requestIdInput, status) {
  const requestId = validateId(requestIdInput, "request");
  if (!REQUEST_STATUSES.has(status)) {
    throw new MentorshipError(400, "Choose accepted or rejected as the request status.");
  }
  const [result] = await pool.execute(
    `UPDATE mentorship_requests
     SET status = ?
     WHERE id = ? AND alumni_id = ? AND status IN ('pending', 'requested')`,
    [status, requestId, alumniId]
  );
  if (result.affectedRows === 1) {
    return { id: requestId, status };
  }

  const [requests] = await pool.execute(
    "SELECT alumni_id AS alumniId, status FROM mentorship_requests WHERE id = ?",
    [requestId]
  );
  if (!requests[0]) {
    throw new MentorshipError(404, "Mentorship request not found.");
  }
  if (String(requests[0].alumniId) !== String(alumniId)) {
    throw new MentorshipError(403, "You can only manage requests addressed to you.");
  }
  throw new MentorshipError(409, "Only pending requests can be updated.");
}

async function listAdminRequests() {
  const [requests] = await pool.execute(
    `SELECT r.id, r.student_id AS studentId, r.alumni_id AS alumniId,
            r.message, r.status, r.created_at AS createdAt, r.updated_at AS updatedAt,
            sp.first_name AS studentFirstName, sp.last_name AS studentLastName,
            sp.department AS studentDepartment, sp.graduation_year AS studentGraduationYear,
            ap.first_name AS alumniFirstName, ap.last_name AS alumniLastName,
            ap.company, ap.current_position AS jobTitle
     FROM mentorship_requests r
     LEFT JOIN profiles sp ON sp.user_id = r.student_id
     LEFT JOIN profiles ap ON ap.user_id = r.alumni_id
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT 500`
  );
  return requests.map((request) => ({
    ...request,
    status: request.status === "requested" ? "pending" : request.status === "declined" ? "rejected" : request.status
  }));
}

module.exports = {
  MentorshipError,
  createRequest,
  getMentor,
  listAdminRequests,
  listAlumniConnections,
  listAlumniRequests,
  listMentors,
  listStudentRequests,
  updateRequest
};
