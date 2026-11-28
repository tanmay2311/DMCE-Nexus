const bcrypt = require("bcryptjs");
const pool = require("../../config/database");

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const MAX_GRADUATION_YEAR = new Date().getFullYear() + 10;

class AuthError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function validateRegistration(role, body) {
  if (!["student", "alumni"].includes(role)) {
    throw new AuthError(403, "Admin accounts cannot be created through public registration.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AuthError(400, "Provide valid registration details.");
  }
  if (body.role !== undefined) {
    throw new AuthError(400, "The registration role is selected by the page. Admin registration is not available.");
  }

  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const department = typeof body.department === "string" ? body.department.trim() : "";
  const graduationYear = Number(body.graduationYear);
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!name || name.length > 161) {
    throw new AuthError(400, "Enter your name using no more than 161 characters.");
  }
  if (!emailPattern.test(email) || email.length > 254) {
    throw new AuthError(400, "Enter a valid email address.");
  }
  if (password.length < MIN_PASSWORD_LENGTH || Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new AuthError(400, "Password must be at least 8 characters and no more than 72 bytes.");
  }
  if (!department || department.length > 120) {
    throw new AuthError(400, "Enter your department using no more than 120 characters.");
  }
  if (
    !Number.isInteger(graduationYear) ||
    graduationYear < 1950 ||
    graduationYear > MAX_GRADUATION_YEAR
  ) {
    throw new AuthError(400, `Enter a graduation year between 1950 and ${MAX_GRADUATION_YEAR}.`);
  }

  const nameParts = name.split(" ");
  const firstName = nameParts.shift();
  const lastName = nameParts.join(" ");
  if (firstName.length > 80 || lastName.length > 80) {
    throw new AuthError(400, "First and last names must each be no more than 80 characters.");
  }

  const profile = {
    firstName,
    lastName,
    department,
    graduationYear
  };

  if (role === "alumni") {
    const company = typeof body.company === "string" ? body.company.trim() : "";
    const jobTitle = typeof body.jobTitle === "string" ? body.jobTitle.trim() : "";
    if (!company || company.length > 150) {
      throw new AuthError(400, "Enter your current company using no more than 150 characters.");
    }
    if (!jobTitle || jobTitle.length > 150) {
      throw new AuthError(400, "Enter your job title using no more than 150 characters.");
    }
    profile.company = company;
    profile.jobTitle = jobTitle;
  }

  return { email, password, profile };
}

async function createAccount(role, body) {
  const { email, password, profile } = validateRegistration(role, body);
  const passwordHash = await bcrypt.hash(password, 12);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      "INSERT INTO users (email, password_hash, role, status) VALUES (?, ?, ?, 'active')",
      [email, passwordHash, role]
    );
    await connection.execute(
      `INSERT INTO profiles
         (user_id, first_name, last_name, department, graduation_year, company, current_position)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        result.insertId,
        profile.firstName,
        profile.lastName,
        profile.department,
        profile.graduationYear,
        profile.company || null,
        profile.jobTitle || null
      ]
    );
    await connection.commit();

    return {
      id: result.insertId,
      email,
      role,
      firstName: profile.firstName,
      lastName: profile.lastName
    };
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw new AuthError(409, "An account with this email address already exists.");
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function verifyCredentials(emailInput, passwordInput) {
  const email = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  const password = typeof passwordInput === "string" ? passwordInput : "";
  if (!email || !password) {
    throw new AuthError(400, "Enter your email address and password.");
  }

  const [users] = await pool.execute(
    `SELECT u.id, u.email, u.password_hash, u.role, u.status, p.first_name, p.last_name
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.email = ?`,
    [email]
  );
  const user = users[0];
  const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false;

  if (!user || !passwordMatches) {
    throw new AuthError(401, "Email or password is incorrect.");
  }
  if (user.status !== "active") {
    throw new AuthError(403, "This account is not active. Contact a DMCE administrator.");
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.first_name || "",
    lastName: user.last_name || ""
  };
}

module.exports = { AuthError, createAccount, verifyCredentials };
