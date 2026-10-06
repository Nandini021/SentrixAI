import mongoose, { Schema, type Model } from "mongoose";

export interface AuditBlock {
  index: number;
  eventType: string;
  actorUserId: number | null;
  eventData: Record<string, unknown>;
  currentHash: string;
  event: string;
  actor: string;
  timestamp: string;
  previousHash: string;
  hash: string;
  verified: boolean;
  createdAt: Date;
  createdByUserId: number | null;
}

export type InsertAuditBlock = Omit<AuditBlock, "createdAt"> & {
  createdAt?: Date;
};

const auditBlockSchema = new Schema<AuditBlock>(
  {
    index: { type: Number, required: true, unique: true, index: true },
    eventType: { type: String, default: "legacy", required: true },
    actorUserId: { type: Number, default: null, index: true },
    eventData: { type: Schema.Types.Mixed, default: {} },
    currentHash: { type: String, default: "" },
    event: { type: String, required: true },
    actor: { type: String, required: true },
    timestamp: { type: String, required: true },
    previousHash: { type: String, required: true },
    hash: { type: String, required: true },
    verified: { type: Boolean, default: true },
    createdByUserId: { type: Number, default: null, index: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

export const AuditBlockModel: Model<AuditBlock> =
  (mongoose.models.AuditBlock as Model<AuditBlock>) ||
  mongoose.model<AuditBlock>("AuditBlock", auditBlockSchema);
