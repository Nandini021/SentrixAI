import mongoose, { Schema, type Document, type Model } from "mongoose";
import { getNextSequence } from "../counter";

export interface LoginAuditEvent {
  id: number;
  userId: number | null;
  eventType: string;
  ipAddress: string | null;
  deviceIdentifier: string | null;
  userAgent: string | null;
  success: string;
  reason: string | null;
  approxLocation: string | null;
  createdAt: Date;
}

export type InsertLoginAuditEvent = Omit<LoginAuditEvent, "id" | "createdAt"> & {
  createdAt?: Date;
};

export interface LoginAuditEventDocument extends Omit<LoginAuditEvent, "id">, Document {
  id: number;
}

const loginAuditEventSchema = new Schema<LoginAuditEventDocument>(
  {
    id: { type: Number, unique: true, index: true },
    userId: { type: Number, default: null, index: true },
    eventType: { type: String, required: true, index: true },
    ipAddress: { type: String, default: null, index: true },
    deviceIdentifier: { type: String, default: null },
    userAgent: { type: String, default: null },
    success: { type: String, required: true },
    reason: { type: String, default: null },
    approxLocation: { type: String, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

loginAuditEventSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("login_audit_events");
  }
});

export const LoginAuditEventModel: Model<LoginAuditEventDocument> =
  (mongoose.models.LoginAuditEvent as Model<LoginAuditEventDocument>) ||
  mongoose.model<LoginAuditEventDocument>("LoginAuditEvent", loginAuditEventSchema);
