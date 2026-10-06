import mongoose, { Schema, type Model } from "mongoose";

export const complianceStatuses = ["PASS", "FAIL", "WARNING", "NOT_CHECKED"] as const;
export type ComplianceStatus = (typeof complianceStatuses)[number];

export interface ComplianceControl {
  controlId: string;
  category: string;
  title: string;
  description: string;
  status: ComplianceStatus;
  evidenceNotes: string;
  lastChecked: Date | null;
  updatedByUserId: number | null;
}

export type InsertComplianceControl = ComplianceControl;

const complianceControlSchema = new Schema<ComplianceControl>(
  {
    controlId: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    status: { type: String, enum: complianceStatuses, default: "NOT_CHECKED", required: true },
    evidenceNotes: { type: String, default: "" },
    lastChecked: { type: Date, default: null },
    updatedByUserId: { type: Number, default: null },
  },
  {
    versionKey: false,
  }
);

export const ComplianceControlModel: Model<ComplianceControl> =
  (mongoose.models.ComplianceControl as Model<ComplianceControl>) ||
  mongoose.model<ComplianceControl>("ComplianceControl", complianceControlSchema);
