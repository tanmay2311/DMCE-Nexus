const pool = require("../../config/database");

const ACCOUNT_STATUSES = new Set(["active", "pending", "suspended"]);

class AdminError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function listUsers() {
  const [users] = await pool.query(
    `SELECT u.id, u.email, u.role, u.status, u.created_at,
            p.first_name, p.last_name, p.department, p.graduation_year,
            p.company, p.current_position, p.location, p.bio, p.skills
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     ORDER BY u.created_at DESC, u.id DESC`
  );
  return users;
}

async function updateUserStatus(userIdInput, status) {
  if (!/^[1-9]\d*$/.test(userIdInput) || !Number.isSafeInteger(Number(userIdInput))) {
    throw new AdminError(400, "Enter a valid user ID.");
  }
  if (!ACCOUNT_STATUSES.has(status)) {
    throw new AdminError(400, "Choose active, pending, or suspended as the account status.");
  }

  const [users] = await pool.execute(
    "SELECT id, role FROM users WHERE id = ?",
    [userIdInput]
  );
  const target = users[0];
  if (!target) {
    throw new AdminError(404, "User not found.");
  }
  if (target.role === "admin") {
    throw new AdminError(403, "Administrator accounts are protected from status changes.");
  }

  await pool.execute(
    "UPDATE users SET status = ? WHERE id = ?",
    [status, target.id]
  );
  return { id: target.id, status };
}

module.exports = { AdminError, listUsers, updateUserStatus };
