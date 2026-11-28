const mysql = require("mysql2/promise");

const missingCredentials = ["DB_USER", "DB_PASSWORD"].filter(
  (key) => typeof process.env[key] !== "string" || process.env[key].trim() === ""
);

if (missingCredentials.length > 0) {
  throw new Error(
    `Missing required MySQL environment variable(s): ${missingCredentials.join(", ")}. ` +
      "Set them before starting the application."
  );
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "dmce_alumni_connect",
  dateStrings: ["DATE"],
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool;
