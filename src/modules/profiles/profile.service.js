const pool = require("../../config/database");

const MAX_GRADUATION_YEAR = new Date().getFullYear() + 10;

class ProfileError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null || value === "") {
    return "";
  }
  if (typeof value !== "string") {
    throw new ProfileError(400, `${label} must be text.`);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw new ProfileError(400, `${label} must be no more than ${maxLength} characters.`);
  }
  return text;
}

function validateProfile(role, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ProfileError(400, "Provide valid profile details.");
  }
  if (body.id !== undefined || body.userId !== undefined || body.role !== undefined) {
    throw new ProfileError(400, "Profile ownership and account role cannot be changed.");
  }

  const name = optionalText(body.name, "Name", 161).replace(/\s+/g, " ");
  const department = optionalText(body.department, "Department", 120);
  const graduationYear = Number(body.graduationYear);
  if (!name) {
    throw new ProfileError(400, "Name is required.");
  }
  if (!department) {
    throw new ProfileError(400, "Department is required.");
  }
  if (
    !Number.isInteger(graduationYear) ||
    graduationYear < 1950 ||
    graduationYear > MAX_GRADUATION_YEAR
  ) {
    throw new ProfileError(
      400,
      `Enter a graduation year between 1950 and ${MAX_GRADUATION_YEAR}.`
    );
  }

  const [firstName, ...lastNameParts] = name.split(" ");
  const lastName = lastNameParts.join(" ");
  if (firstName.length > 80 || lastName.length > 80) {
    throw new ProfileError(400, "First and last names must each be no more than 80 characters.");
  }

  const profile = {
    firstName,
    lastName,
    department,
    graduationYear,
    bio: optionalText(body.bio, "Bio", 2000),
    location: optionalText(body.location, "Location", 150),
    skills: optionalText(body.skills, "Skills", 1000),
    company: null,
    jobTitle: null
  };

  if (role === "alumni") {
    profile.company = optionalText(body.company, "Company", 150);
    profile.jobTitle = optionalText(body.jobTitle, "Job title", 150);
  } else if (body.company !== undefined || body.jobTitle !== undefined) {
    throw new ProfileError(400, "Only alumni can update company and job title.");
  }

  return profile;
}

async function getOwnProfile(userId) {
  const [rows] = await pool.execute(
    `SELECT u.email, u.role,
            p.first_name, p.last_name, p.department, p.graduation_year,
            p.company, p.current_position, p.bio, p.location, p.skills
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.id = ?`,
    [userId]
  );
  const row = rows[0];
  if (!row) {
    return null;
  }

  const hasProfile = row.first_name !== null;
  const profile = hasProfile
    ? {
        first_name: row.first_name,
        last_name: row.last_name,
        department: row.department,
        graduation_year: row.graduation_year,
        company: row.company,
        current_position: row.current_position,
        bio: row.bio,
        location: row.location,
        skills: row.skills
      }
    : null;

  return {
    user: { email: row.email, role: row.role },
    profile
  };
}

async function updateOwnProfile(userId, role, body) {
  const profile = validateProfile(role, body);
  await pool.execute(
    `INSERT INTO profiles
       (user_id, first_name, last_name, department, graduation_year,
        company, current_position, bio, location, skills)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       first_name = VALUES(first_name),
       last_name = VALUES(last_name),
       department = VALUES(department),
       graduation_year = VALUES(graduation_year),
       company = VALUES(company),
       current_position = VALUES(current_position),
       bio = VALUES(bio),
       location = VALUES(location),
       skills = VALUES(skills)`,
    [
      userId,
      profile.firstName,
      profile.lastName,
      profile.department,
      profile.graduationYear,
      profile.company || null,
      profile.jobTitle || null,
      profile.bio || null,
      profile.location || null,
      profile.skills || null
    ]
  );

  return getOwnProfile(userId);
}

function getProfileCompletion(profile, role) {
  const fields = [
    profile && profile.first_name,
    profile && profile.last_name,
    profile && profile.department,
    profile && profile.graduation_year,
    profile && profile.bio,
    profile && profile.location,
    profile && profile.skills
  ];
  if (role === "alumni") {
    fields.push(profile && profile.company, profile && profile.current_position);
  }
  const completeFields = fields.filter((value) => value !== null && value !== undefined && String(value).trim());
  return Math.round((completeFields.length / fields.length) * 100);
}

module.exports = {
  ProfileError,
  getOwnProfile,
  getProfileCompletion,
  updateOwnProfile
};
