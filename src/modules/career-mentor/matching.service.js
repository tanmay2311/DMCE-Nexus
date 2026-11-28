const pool = require("../../config/database");

const PREFERENCE_FIELDS = Object.freeze({
  skills: 1000,
  careerInterests: 500,
  preferredIndustry: 150,
  careerGoal: 500,
  preferredTechnologies: 500
});

const MATCH_WEIGHTS = Object.freeze({
  skills: 30,
  careerInterests: 20,
  preferredIndustry: 15,
  department: 10,
  careerGoal: 15,
  preferredTechnologies: 5,
  alumniExperience: 5
});

const STOP_WORDS = new Set(["a", "an", "and", "for", "in", "of", "on", "or", "the", "to", "with"]);

class CareerMentorError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function canonicalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/node\s*\.?\s*js/g, "nodejs")
    .replace(/c\s*\+\s*\+/g, "cplusplus")
    .replace(/c\s*#/g, "csharp")
    .replace(/\.net/g, "dotnet")
    .replace(/[^a-z0-9]/g, "");
}

function listValues(value) {
  const seen = new Set();
  return String(value || "")
    .split(/[,;\n|]+/)
    .map((item) => item.trim())
    .filter((item) => {
      const normalized = canonicalize(item);
      if (!normalized || seen.has(normalized)) {
        return false;
      }
      seen.add(normalized);
      return true;
    });
}

function validatePreferences(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new CareerMentorError(400, "Provide valid career preferences.");
  }
  if (["id", "studentId", "student_id", "role"].some((key) => Object.hasOwn(body, key))) {
    throw new CareerMentorError(400, "Career preference ownership is managed by your account.");
  }

  const preferences = {};
  for (const [field, maxLength] of Object.entries(PREFERENCE_FIELDS)) {
    const value = body[field] === undefined || body[field] === null ? "" : body[field];
    if (typeof value !== "string") {
      throw new CareerMentorError(400, "Career preferences must be text.");
    }
    const clean = value.trim();
    if (clean.length > maxLength) {
      throw new CareerMentorError(400, `Keep ${field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} under ${maxLength} characters.`);
    }
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(clean)) {
      throw new CareerMentorError(400, "Remove unsupported control characters from your preferences.");
    }
    preferences[field] = clean;
  }
  return preferences;
}

function textTokens(value) {
  return String(value || "")
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map(canonicalize)
    .filter((token) => token && !STOP_WORDS.has(token));
}

function preferenceTokens(value) {
  return [...new Set(listValues(value).flatMap(textTokens))];
}

function textMatches(preference, candidateText) {
  const candidateTokens = new Set(textTokens(candidateText));
  return preferenceTokens(preference).filter((token) => candidateTokens.has(token));
}

function listMatches(preference, candidateList) {
  const candidates = new Map(
    listValues(candidateList).map((item) => [canonicalize(item), item])
  );
  return listValues(preference)
    .filter((item) => candidates.has(canonicalize(item)))
    .map((item) => candidates.get(canonicalize(item)));
}

function pointsFor(matches, preference, weight) {
  const total = listValues(preference).length;
  return total ? Math.round((matches.length / total) * weight) : 0;
}

function textPointsFor(matches, preference, weight) {
  const total = preferenceTokens(preference).length;
  return total ? Math.round((matches.length / total) * weight) : 0;
}

function calculateMatch(student, mentor, preferences) {
  const profileText = [
    mentor.jobTitle,
    mentor.company,
    mentor.bio,
    mentor.skills,
    mentor.department
  ].filter(Boolean).join(" ");
  const sharedSkills = listMatches(preferences.skills, mentor.skills);
  const sharedTechnologies = listMatches(preferences.preferredTechnologies, mentor.skills);
  const interestMatches = textMatches(preferences.careerInterests, profileText);
  const industryMatches = textMatches(preferences.preferredIndustry, profileText);
  const goalMatches = textMatches(preferences.careerGoal, profileText);
  const sameDepartment = Boolean(
    student.department &&
    mentor.department &&
    canonicalize(student.department) === canonicalize(mentor.department)
  );
  const hasJobTitle = Boolean(mentor.jobTitle && mentor.jobTitle.trim());
  const hasGraduationYear = Boolean(mentor.graduationYear);
  const componentScores = {
    skills: pointsFor(sharedSkills, preferences.skills, MATCH_WEIGHTS.skills),
    careerInterests: textPointsFor(interestMatches, preferences.careerInterests, MATCH_WEIGHTS.careerInterests),
    preferredIndustry: textPointsFor(industryMatches, preferences.preferredIndustry, MATCH_WEIGHTS.preferredIndustry),
    department: sameDepartment ? MATCH_WEIGHTS.department : 0,
    careerGoal: textPointsFor(goalMatches, preferences.careerGoal, MATCH_WEIGHTS.careerGoal),
    preferredTechnologies: pointsFor(
      sharedTechnologies,
      preferences.preferredTechnologies,
      MATCH_WEIGHTS.preferredTechnologies
    ),
    alumniExperience: (hasJobTitle ? 3 : 0) + (hasGraduationYear ? 2 : 0)
  };
  const score = Math.min(100, Object.values(componentScores).reduce((total, points) => total + points, 0));
  const relevantScore = score - componentScores.alumniExperience;
  const reasons = [];

  if (sharedSkills.length) {
    reasons.push(`Shared skills: ${sharedSkills.join(", ")}.`);
  }
  if (interestMatches.length) {
    reasons.push(`Career interests overlap: ${interestMatches.join(", ")}.`);
  }
  if (industryMatches.length) {
    reasons.push(`Profile details align with your preferred industry: ${industryMatches.join(", ")}.`);
  }
  if (sameDepartment) {
    reasons.push("You share the same DMCE department.");
  }
  if (goalMatches.length) {
    reasons.push(`Profile details relate to your career goal: ${goalMatches.join(", ")}.`);
  }
  if (sharedTechnologies.length) {
    reasons.push(`Preferred technologies in common: ${sharedTechnologies.join(", ")}.`);
  }
  if (hasJobTitle || hasGraduationYear) {
    reasons.push("The alumni profile includes professional experience details.");
  }

  return {
    ...mentor,
    matchScore: score,
    matchBreakdown: componentScores,
    reasons,
    isSuitable: score >= 15 && relevantScore > 0
  };
}

async function getPreferences(studentId) {
  const [rows] = await pool.execute(
    `SELECT p.department, p.skills AS profileSkills,
            cp.student_id AS savedPreferenceOwner,
            cp.skills, cp.career_interests AS careerInterests,
            cp.preferred_industry AS preferredIndustry,
            cp.career_goal AS careerGoal,
            cp.preferred_technologies AS preferredTechnologies
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     LEFT JOIN student_career_preferences cp ON cp.student_id = u.id
     WHERE u.id = ? AND u.role = 'student'`,
    [studentId]
  );
  if (!rows[0]) {
    throw new CareerMentorError(404, "Student profile not found.");
  }
  const row = rows[0];
  const hasSavedPreferences = row.savedPreferenceOwner !== null;
  return {
    preferences: {
      skills: hasSavedPreferences ? row.skills || "" : row.profileSkills || "",
      careerInterests: row.careerInterests || "",
      preferredIndustry: row.preferredIndustry || "",
      careerGoal: row.careerGoal || "",
      preferredTechnologies: row.preferredTechnologies || ""
    },
    profile: {
      department: row.department || "",
      skills: row.profileSkills || ""
    },
    hasSavedPreferences
  };
}

async function savePreferences(studentId, body) {
  const preferences = validatePreferences(body);
  await pool.execute(
    `INSERT INTO student_career_preferences
       (student_id, skills, career_interests, preferred_industry, career_goal, preferred_technologies)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       skills = VALUES(skills),
       career_interests = VALUES(career_interests),
       preferred_industry = VALUES(preferred_industry),
       career_goal = VALUES(career_goal),
       preferred_technologies = VALUES(preferred_technologies)`,
    [
      studentId,
      preferences.skills,
      preferences.careerInterests,
      preferences.preferredIndustry,
      preferences.careerGoal,
      preferences.preferredTechnologies
    ]
  );
  return getPreferences(studentId);
}

async function recommendMentors(studentId) {
  const { preferences, profile } = await getPreferences(studentId);
  const [mentors] = await pool.execute(
    `SELECT u.id, p.first_name AS firstName, p.last_name AS lastName,
            p.department, p.graduation_year AS graduationYear,
            p.current_position AS jobTitle, p.company, p.location,
            p.skills, p.bio, NULL AS profileImage
     FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.id <> ?
       AND u.role = 'alumni'
       AND u.status = 'active'
       AND p.is_public = TRUE
     ORDER BY p.first_name, p.last_name, u.id`,
    [studentId]
  );

  const recommendations = mentors
    .map((mentor) => calculateMatch(profile, mentor, preferences))
    .filter((mentor) => mentor.isSuitable)
    .sort((left, right) =>
      right.matchScore - left.matchScore ||
      `${left.firstName} ${left.lastName}`.localeCompare(`${right.firstName} ${right.lastName}`) ||
      Number(left.id) - Number(right.id)
    )
    .map(({ isSuitable, ...mentor }) => mentor);

  const hasPreferences = Object.values(preferences).some((value) => value.trim());
  let message = "";
  if (!recommendations.length) {
    message = hasPreferences
      ? "No close profile matches were found. Try broadening your skills, interests, or preferred industry."
      : "Add skills, interests, a career goal, or preferred technologies to find relevant alumni profiles.";
  }

  return {
    recommendations,
    message,
    matchingMethod: "profile_based",
    weights: MATCH_WEIGHTS
  };
}

module.exports = {
  CareerMentorError,
  MATCH_WEIGHTS,
  calculateMatch,
  getPreferences,
  recommendMentors,
  savePreferences,
  validatePreferences
};
