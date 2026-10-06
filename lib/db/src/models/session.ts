import mongoose, { Schema, type Document, type Model } from "mongoose";
import { getNextSequence } from "../counter";

export interface Session {
  id: number;
  userId: number;
  tokenHash: string;
  deviceIdentifier: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  logoutAt: Date | null;
}

export type InsertSession = Omit<Session, "id" | "createdAt"> & {
  createdAt?: Date;
  lastSeenAt?: Date;
  logoutAt?: Date | null;
};

export interface SessionDocument extends Omit<Session, "id">, Document {
  id: number;
}

const sessionSchema = new Schema<SessionDocument>(
  {
    id: { type: Number, unique: true, index: true },
    userId: { type: Number, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    deviceIdentifier: { type: String, default: null },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
    logoutAt: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

sessionSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("sessions");
  }
});

export const SessionModel: Model<SessionDocument> =
  (mongoose.models.Session as Model<SessionDocument>) ||
  mongoose.model<SessionDocument>("Session", sessionSchema);
