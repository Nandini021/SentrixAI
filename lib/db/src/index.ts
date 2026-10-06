import { connectDb, disconnectDb, getMongoUri, isDbConnected, mongoose } from "./connection";

// Initialize MongoDB connection
let dbInstance: typeof mongoose | null = null;

export async function getDb(): Promise<typeof mongoose> {
  if (!dbInstance) {
    dbInstance = await connectDb();
  }
  return dbInstance;
}

export { mongoose, connectDb, disconnectDb, getMongoUri, isDbConnected };

// Export all Mongoose models
export * from "./models";
