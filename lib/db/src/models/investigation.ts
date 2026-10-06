import mongoose, { Schema, type Model } from "mongoose";

export const investigationStatuses = ["Open", "Under Investigation", "Contained", "Closed"] as const;
export type InvestigationStatus = (typeof investigationStatuses)[number];

export const investigationSeverities = ["Critical", "High", "Medium", "Low"] as const;
export type InvestigationSeverity = (typeof investigationSeverities)[number];

export interface Investigation {
  id: string;
  title: string;
  status: InvestigationStatus;
  severity: InvestigationSeverity;
  riskScore: number;
  evidenceId: string | null;
  evidenceFilename: string | null;
  leadIndicator: string;
  summary: string;
  findings: Array<{ title: string; detail: string; severity: string }>;
  indicators: Array<{ type: string; value: string }>;
  timeline: Array<{ time: string; event: string; actor?: string }>;
  trinetraAssessment: string;
  recommendedActions: string[];
  relatedAlertId: string | null;
  relatedIncidentId: string | null;
  assignedTo: string;
  createdByUserId: number;
  isDemo: boolean;
  demoRevokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const investigationSchema = new Schema<Investigation>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    status: { type: String, enum: investigationStatuses, default: "Open", index: true },
    severity: { type: String, enum: investigationSeverities, default: "Medium", index: true },
    riskScore: { type: Number, default: 0 },
    evidenceId: { type: String, default: null, index: true },
    evidenceFilename: { type: String, default: null },
    leadIndicator: { type: String, default: "" },
    summary: { type: String, default: "" },
    findings: [
      {
        title: { type: String, required: true },
        detail: { type: String, required: true },
        severity: { type: String, default: "Medium" },
      },
    ],
    indicators: [
      {
        type: { type: String, required: true },
        value: { type: String, required: true },
      },
    ],
    timeline: [
      {
        time: { type: String, required: true },
        event: { type: String, required: true },
        actor: { type: String, default: null },
      },
    ],
    trinetraAssessment: { type: String, default: "" },
    recommendedActions: [{ type: String }],
    relatedAlertId: { type: String, default: null, index: true },
    relatedIncidentId: { type: String, default: null, index: true },
    assignedTo: { type: String, default: "Security Desk" },
    createdByUserId: { type: Number, required: true, index: true },
    isDemo: { type: Boolean, default: false, index: true },
    demoRevokedAt: { type: Date, default: null, index: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const InvestigationModel: Model<Investigation> =
  (mongoose.models.Investigation as Model<Investigation>) ||
  mongoose.model<Investigation>("Investigation", investigationSchema);
