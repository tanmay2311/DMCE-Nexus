require("dotenv").config();

const app = require("./app");
const pool = require("./config/database");

const port = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    const connection = await pool.getConnection();
    connection.release();
    console.log("MySQL database connection verified.");

    await app.locals.initializeSessionStore();
    console.log("MySQL session store is ready.");

    app.listen(port, () => {
      console.log(`DMCE Alumni Connect is running at http://localhost:${port}`);
    });
  } catch (error) {
    console.error("Could not connect to MySQL:", error.message);
    process.exitCode = 1;
    await pool.end();
  }
}

startServer();
