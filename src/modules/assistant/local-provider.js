const pool = require("../../config/database");
const mentorshipService = require("../mentorship/mentorship.service");
const knowledgeBase = require("./knowledge-base");

function findIntent(message) {
  return knowledgeBase.find((entry) => entry.patterns.some((pattern) => pattern.test(message)));
}

async function listCurrentOpportunities() {
  const [rows] = await pool.execute(
    `SELECT id, title, company, location, job_type AS jobType
     FROM jobs
     WHERE status IN ('active', 'open')
       AND (application_deadline IS NULL OR application_deadline >= CURDATE())
     ORDER BY created_at DESC, id DESC
     LIMIT 3`
  );
  return rows.map((job) => ({
    ...job,
    href: `/opportunity.html?id=${encodeURIComponent(job.id)}`
  }));
}

async function listPublicMentors() {
  const mentors = await mentorshipService.listMentors({});
  return mentors.slice(0, 3).map((mentor) => ({
    id: mentor.id,
    name: `${mentor.firstName} ${mentor.lastName}`.trim(),
    jobTitle: mentor.jobTitle,
    company: mentor.company,
    department: mentor.department,
    href: `/mentor-profile.html?id=${encodeURIComponent(mentor.id)}`
  }));
}

async function respond(role, message) {
  const intent = findIntent(message);
  if (!intent) {
    return {
      answer: role === "student"
        ? "I can help with opportunities, alumni mentors, application and mentorship statuses, platform navigation, or practical career preparation. Try one of the suggested questions."
        : "I can help with opportunity publishing, applicant review, mentorship requests, platform navigation, or practical career guidance. Try one of the suggested questions.",
      links: []
    };
  }

  const response = {
    answer: intent.responses[role],
    links: intent.links[role] || []
  };

  if (intent.id === "opportunities" && role === "student") {
    response.opportunities = await listCurrentOpportunities();
    if (!response.opportunities.length) {
      response.answer += " There are no active listings available right now; check again soon.";
    }
  }

  if (intent.id === "mentors" && role === "student") {
    response.mentors = await listPublicMentors();
    if (!response.mentors.length) {
      response.answer += " No public alumni profiles are available to recommend right now.";
    }
  }

  return response;
}

module.exports = { respond };
