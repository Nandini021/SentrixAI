import mongoose, { Schema, type Model } from "mongoose";
import { getNextSequence } from "../counter";

export const notificationTypes = [
  "LOGIN_SUCCESS_NEW_DEVICE",
  "LOGIN_SUCCESS_NEW_IP",
  "LOGIN_FAILED",
  "LOGIN_BLOCKED",
  "ACCOUNT_BLOCKED",
  "IP_BLOCKED",
  "SECURITY_ALERT",
  "UNAUTHORIZED_FILE_ACCESS",
  "UNAUTHORIZED_EVIDENCE_ACCESS",
  "FILE_UPLOADED",
] as const;
export type NotificationType = (typeof notificationTypes)[number];

export const notificationSeverities = ["info", "warning", "critical"] as const;
export type NotificationSeverity = (typeof notificationSeverities)[number];

export interface SecurityNotification {
  id: number;
  userId: number;
  type: NotificationType;
  message: string;
  severity: NotificationSeverity;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  approxLocation: string | null;
  createdAt: Date;
  readAt: Date | null;
}

export interface SecurityNotificationDocument
  extends Omit<SecurityNotification, "id">,
    mongoose.Document {
  id: number;
}

const securityNotificationSchema = new Schema<SecurityNotificationDocument>(
  {
    id: { type: Number, unique: true, index: true },
    userId: { type: Number, required: true, index: true },
    type: { type: String, enum: notificationTypes, required: true },
    message: { type: String, required: true },
    severity: { type: String, enum: notificationSeverities, default: "info" },
    relatedEntityType: { type: String, default: null },
    relatedEntityId: { type: String, default: null },
    approxLocation: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

securityNotificationSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("security_notifications");
  }
});

export const SecurityNotificationModel: Model<SecurityNotificationDocument> =
  (mongoose.models.SecurityNotification as Model<SecurityNotificationDocument>) ||
  mongoose.model<SecurityNotificationDocument>(
    "SecurityNotification",
    securityNotificationSchema
  );
