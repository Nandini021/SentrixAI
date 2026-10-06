import mongoose, { Schema, type Document, type Model } from "mongoose";
import { getNextSequence } from "../counter";

export const securityBlockTypes = ["USER", "IP"] as const;
export type SecurityBlockType = (typeof securityBlockTypes)[number];

export interface SecurityBlock {
  id: number;
  blockType: SecurityBlockType;
  userId: number | null;
  ipAddress: string | null;
  reason: string;
  createdAt: Date;
  createdByUserId: number | null;
  revokedAt: Date | null;
  isDemo: boolean;
}

export type InsertSecurityBlock = Omit<SecurityBlock, "id" | "createdAt"> & {
  createdAt?: Date;
  revokedAt?: Date | null;
};

export interface SecurityBlockDocument extends Omit<SecurityBlock, "id">, Document {
  id: number;
}

const securityBlockSchema = new Schema<SecurityBlockDocument>(
  {
    id: { type: Number, unique: true, index: true },
    blockType: { type: String, enum: securityBlockTypes, required: true, index: true },
    userId: { type: Number, default: null, index: true },
    ipAddress: { type: String, default: null, index: true },
    reason: { type: String, required: true },
    createdByUserId: { type: Number, default: null, index: true },
    revokedAt: { type: Date, default: null, index: true },
    isDemo: { type: Boolean, default: false, index: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

securityBlockSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("security_blocks");
  }
});

export const SecurityBlockModel: Model<SecurityBlockDocument> =
  (mongoose.models.SecurityBlock as Model<SecurityBlockDocument>) ||
  mongoose.model<SecurityBlockDocument>("SecurityBlock", securityBlockSchema);
