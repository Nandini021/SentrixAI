import mongoose, { Schema, type Model } from "mongoose";
import { alertSeverities, type AlertSeverity } from "./securityAlert";

export const incidentStatuses = ["Open", "Investigating", "Contained", "Resolved", "False Positive"] as const;
export type IncidentStatus = (typeof incidentStatuses)[number];

export interface SecurityIncident {
  id: string;
  alertId: string | null;
  title: string;
  severity: AlertSeverity;
  status: IncidentStatus;
  assignee: string;
  createdAt: string;
  explanation: string;
  detectedAt: Date | null;
  responseAction: string | null;
  resolutionNotes: string | null;
  resolvedAt: Date | null;
  isDemo: boolean;
  demoRevokedAt: Date | null;
}

export type InsertSecurityIncident = SecurityIncident;

const securityIncidentSchema = new Schema<SecurityIncident>(
  {
    id: { type: String, required: true, unique: true, index: true },
    alertId: { type: String, default: null, index: true },
    title: { type: String, required: true },
    severity: { type: String, enum: alertSeverities, required: true, index: true },
    status: { type: String, enum: incidentStatuses, required: true, index: true },
    assignee: { type: String, required: true },
    createdAt: { type: String, required: true },
    explanation: { type: String, required: true },
    detectedAt: { type: Date, default: Date.now },
    responseAction: { type: String, default: null },
    resolutionNotes: { type: String, default: null },
    resolvedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false, index: true },
    demoRevokedAt: { type: Date, default: null, index: true },
  },
  {
    versionKey: false,
  }
);

export const SecurityIncidentModel: Model<SecurityIncident> =
  (mongoose.models.SecurityIncident as Model<SecurityIncident>) ||
  mongoose.model<SecurityIncident>("SecurityIncident", securityIncidentSchema);
