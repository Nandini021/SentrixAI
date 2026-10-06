import mongoose, { Schema, type Model } from "mongoose";

export interface ResourceAccessEvent {
  id: string;
  resourceType: string;
  resourceId: string;
  resourceOwnerId: number;
  requesterUserId: number;
  requesterEmail: string;
  action: "VIEW" | "DOWNLOAD" | "DELETE" | "ANALYZE";
  decision: "ALLOW" | "DENY";
  reason: string;
  ipAddress: string;
  deviceIdentifier: string;
  riskScore: number;
  createdAt: Date;
}

const resourceAccessEventSchema = new Schema<ResourceAccessEvent>(
  {
    id: { type: String, required: true, unique: true, index: true },
    resourceType: { type: String, default: "EVIDENCE", index: true },
    resourceId: { type: String, required: true, index: true },
    resourceOwnerId: { type: Number, required: true, index: true },
    requesterUserId: { type: Number, required: true, index: true },
    requesterEmail: { type: String, required: true, index: true },
    action: { type: String, enum: ["VIEW", "DOWNLOAD", "DELETE", "ANALYZE"], required: true },
    decision: { type: String, enum: ["ALLOW", "DENY"], required: true, index: true },
    reason: { type: String, default: "" },
    ipAddress: { type: String, default: "unknown-ip", index: true },
    deviceIdentifier: { type: String, default: "unknown-device" },
    riskScore: { type: Number, default: 0 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

export const ResourceAccessEventModel: Model<ResourceAccessEvent> =
  (mongoose.models.ResourceAccessEvent as Model<ResourceAccessEvent>) ||
  mongoose.model<ResourceAccessEvent>("ResourceAccessEvent", resourceAccessEventSchema);
