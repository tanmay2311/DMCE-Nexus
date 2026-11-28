const pool = require("../../config/database");
const { getProfileCompletion } = require("../profiles/profile.service");
const { listActiveJobs } = require("../jobs/jobs.service");

async function getProfile(userId) {
  const [rows] = await pool.execute(
    `SELECT first_name, last_name, department, graduation_year, company,
            current_position, bio, location, skills
     FROM profiles WHERE user_id = ?`,
    [userId]
  );
  return rows[0] || null;
}

async function getMentorshipSummary(userId, role) {
  const userColumn = role === "student" ? "student_id" : "alumni_id";
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(status IN ('pending', 'requested')), 0) AS pending,
            COALESCE(SUM(status = 'accepted'), 0) AS accepted,
            COALESCE(SUM(status = 'rejected' OR status = 'declined'), 0) AS rejected,
            COALESCE(SUM(status = 'completed'), 0) AS completed
     FROM mentorship_requests WHERE ${userColumn} = ?`,
    [userId]
  );
  return rows[0];
}

async function getStudentDashboard(user) {
  const [profile, mentorshipSummary, recentJobOpportunities, applicationRows] = await Promise.all([
    getProfile(user.id),
    getMentorshipSummary(user.id, "student"),
    listActiveJobs({}, user.id),
    pool.execute(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(status = 'under_review'), 0) AS underReview,
              COALESCE(SUM(status = 'shortlisted'), 0) AS shortlisted,
              COALESCE(SUM(status = 'selected'), 0) AS selected
       FROM applications WHERE student_id = ?`,
      [user.id]
    )
  ]);
  return {
    user,
    profile,
    profileCompletion: getProfileCompletion(profile, "student"),
    recentJobOpportunities: recentJobOpportunities.slice(0, 3),
    mentorshipSummary,
    applicationSummary: applicationRows[0][0]
  };
}

async function getAlumniDashboard(user) {
  const [profile, mentorshipSummary, jobSummaryRows] = await Promise.all([
    getProfile(user.id),
    getMentorshipSummary(user.id, "alumni"),
    pool.execute(
      `SELECT COUNT(DISTINCT j.id) AS totalListings,
              COUNT(a.id) AS totalApplicants,
              COALESCE(SUM(a.status = 'under_review'), 0) AS underReview
       FROM jobs j
       LEFT JOIN applications a ON a.job_id = j.id
       WHERE j.posted_by = ? AND j.status != 'removed'`,
      [user.id]
    )
  ]);
  return {
    user,
    profile,
    profileCompletion: getProfileCompletion(profile, "alumni"),
    mentorshipSummary,
    jobSummary: jobSummaryRows[0][0]
  };
}

async function getAdminDashboard(user) {
  const [
    totalsResult,
    registrationsResult,
    opportunityStatsResult,
    recentJobActivityResult,
    mentorshipStatsResult
  ] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM users) AS total_users,
         (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
         (SELECT COUNT(*) FROM users WHERE role = 'alumni') AS alumni,
         (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
         (SELECT COUNT(*) FROM applications) AS total_applications,
         (SELECT COUNT(*) FROM jobs
          WHERE status IN ('active', 'open')
            AND (application_deadline IS NULL OR application_deadline >= CURDATE())
         ) AS active_opportunities`
    ),
    pool.query(
      `SELECT u.id, u.email, u.role, u.status, u.created_at,
              p.first_name, p.last_name, p.department
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT 6`
    ),
    pool.query(
      `SELECT COUNT(*) AS total_listings,
              COALESCE(SUM(status IN ('active', 'open')
                AND (application_deadline IS NULL OR application_deadline >= CURDATE())), 0) AS active_listings,
              (SELECT COUNT(*) FROM applications) AS total_applications
       FROM jobs WHERE status != 'removed'`
    ),
    pool.query(
      `SELECT activityType, itemId, label, detail, activityAt
       FROM (
         SELECT 'listing' AS activityType, j.id AS itemId, j.title AS label,
                CONCAT(j.company, ' · ', j.status) AS detail, j.created_at AS activityAt
         FROM jobs j
         UNION ALL
         SELECT 'application' AS activityType, a.id AS itemId, j.title AS label,
                CONCAT(COALESCE(CONCAT(p.first_name, ' ', p.last_name), u.email), ' applied') AS detail,
                a.applied_at AS activityAt
         FROM applications a
         JOIN jobs j ON j.id = a.job_id
         JOIN users u ON u.id = a.student_id
         LEFT JOIN profiles p ON p.user_id = a.student_id
       ) activity
       ORDER BY activityAt DESC, itemId DESC
       LIMIT 8`
    ),
    pool.query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(status IN ('pending', 'requested')), 0) AS pending,
              COALESCE(SUM(status = 'accepted'), 0) AS accepted,
              COALESCE(SUM(status IN ('rejected', 'declined')), 0) AS rejected,
              COALESCE(SUM(status = 'completed'), 0) AS completed
       FROM mentorship_requests`
    )
  ]);
  return {
    user,
    totals: totalsResult[0][0],
    recentRegistrations: registrationsResult[0],
    opportunityStats: opportunityStatsResult[0][0],
    recentJobActivity: recentJobActivityResult[0],
    mentorshipStats: mentorshipStatsResult[0][0]
  };
}

module.exports = {
  getAdminDashboard,
  getAlumniDashboard,
  getStudentDashboard
};
