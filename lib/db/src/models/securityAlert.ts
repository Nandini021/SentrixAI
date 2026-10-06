import mongoose, { Schema, type Model } from "mongoose";

export const alertSeverities = ["Critical", "High", "Medium", "Low"] as const;
export type AlertSeverity = (typeof alertSeverities)[number];

export const alertStatuses = ["New", "Acknowledged", "Escalated", "Resolved", "False Positive"] as const;
export type AlertStatus = (typeof alertStatuses)[number];

export const riskLevels = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type RiskLevel = (typeof riskLevels)[number];

export interface SecurityAlert {
  id: string;
  title: string;
  severity: AlertSeverity;
  source: string;
  user: string;
  ip: string;
  time: string;
  status: AlertStatus;
  explanation: string;
  eventType: string;
  userId: number | null;
  deviceIdentifier: string | null;
  riskScore: number | null;
  riskLevel: RiskLevel | null;
  mlPrediction: string | null;
  isDemo: boolean;
  demoRevokedAt: Date | null;
  resolvedAt: Date | null;
  assignedAdmin: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export type InsertSecurityAlert = Omit<SecurityAlert, "createdAt" | "updatedAt"> & {
  createdAt?: Date;
  updatedAt?: Date;
};

const securityAlertSchema = new Schema<SecurityAlert>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    severity: { type: String, enum: alertSeverities, required: true, index: true },
    source: { type: String, required: true },
    user: { type: String, required: true, index: true },
    ip: { type: String, required: true, index: true },
    time: { type: String, required: true },
    status: { type: String, enum: alertStatuses, required: true, index: true },
    explanation: { type: String, required: true },
    eventType: { type: String, default: "SECURITY_ALERT" },
    userId: { type: Number, default: null, index: true },
    deviceIdentifier: { type: String, default: null },
    riskScore: { type: Number, default: null },
    riskLevel: { type: String, enum: riskLevels, default: null },
    mlPrediction: { type: String, default: null },
    isDemo: { type: Boolean, default: false, index: true },
    demoRevokedAt: { type: Date, default: null, index: true },
    resolvedAt: { type: Date, default: null },
    assignedAdmin: { type: Number, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const SecurityAlertModel: Model<SecurityAlert> =
  (mongoose.models.SecurityAlert as Model<SecurityAlert>) ||
  mongoose.model<SecurityAlert>("SecurityAlert", securityAlertSchema);
