import mongoose from "mongoose";
import dns from "node:dns";

// Configure DNS fallback if the local resolver (loopback or private LAN resolver,
// common on Windows) refuses or cannot resolve Atlas SRV records.
// Private/reserved resolver addresses (loopback, 10/8, 172.16/12, 192.168/16, 169.254/16)
// frequently answer A/AAAA but refuse SRV queries, which makes mongodb+srv:// fail
// with querySrv ECONNREFUSED before any network access to Atlas is attempted.
try {
  const isPrivateOrLoopbackResolver = (server: string): boolean => {
    if (server === "127.0.0.1" || server === "::1") return true;
    const v4 = server.split(".").map(Number);
    if (v4.length === 4 && v4.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      if (v4[0] === 10) return true;
      if (v4[0] === 172 && v4[1] >= 16 && v4[1] <= 31) return true;
      if (v4[0] === 192 && v4[1] === 168) return true;
      if (v4[0] === 169 && v4[1] === 254) return true;
    }
    return false;
  };
  const currentServers = dns.getServers();
  if (currentServers.some(isPrivateOrLoopbackResolver)) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
} catch {
  // Gracefully continue with system default
}

export function getMongoUri(): string {
  let uri = process.env.MONGODB_URI || process.env.DATABASE_URL;
  if (!uri) {
    throw new Error(
      "MONGODB_URI or DATABASE_URL must be set. Please configure your MongoDB Atlas connection string."
    );
  }
  // Sanitize literal angle brackets commonly copied from Atlas templates
  uri = uri.replace(/:<([^>]+)>@/, ":$1@");
  return uri;
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function connectDb(customUri?: string): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const uri = customUri || getMongoUri();

  // Configure Mongoose options for Atlas resilience
  mongoose.set("strictQuery", true);

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20,
      minPoolSize: 2,
      retryWrites: true,
    });
  } catch (err: unknown) {
    const error = err as Error & { reason?: unknown };
    const reasonStr = JSON.stringify(error?.reason || {});
    if (
      error?.message?.includes("alert internal error") ||
      error?.message?.includes("alert number 80") ||
      reasonStr.includes("alert internal error") ||
      reasonStr.includes("alert number 80")
    ) {
      console.error(
        "\n[SentrixAI DB] MongoDB Atlas rejected the TLS handshake (SSL alert number 80).\n" +
        "This occurs when your current public IP address is not whitelisted in MongoDB Atlas.\n" +
        "Please visit https://cloud.mongodb.com -> Security -> Network Access and add your current public IP address.\n"
      );
    }
    throw err;
  }

  return mongoose;
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export { mongoose };
