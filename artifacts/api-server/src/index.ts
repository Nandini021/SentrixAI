import "dotenv/config";
import app from "./app";
import { logger } from "./lib/logger";
import { connectDb } from "@workspace/db";

const rawPort = process.env["PORT"] || "5000";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function startServer() {
  try {
    // Connect to MongoDB before starting the server
    await connectDb();
    logger.info("Connected to MongoDB Atlas");

    app.listen(port, (err) => {
      if (err) {
        logger.error({ err }, "Error listening on port");
        process.exit(1);
      }

      logger.info({ port }, "Server listening");
    });
  } catch (error) {
    logger.error({ error }, "Failed to connect to database");
    console.error("Database connection error details:", error);
    process.exit(1);
  }
}

startServer();
