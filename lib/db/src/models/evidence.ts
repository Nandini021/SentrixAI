import mongoose, { Schema, type Model } from "mongoose";

import { riskLevels, type RiskLevel } from "./securityAlert";

export const evidenceTypes = ["LOG", "REPORT", "INDICATOR", "STATIC_BINARY", "DOCUMENT", "OTHER"] as const;
export type EvidenceType = (typeof evidenceTypes)[number];

export const analysisStatuses = ["PENDING", "ANALYZED", "UNAVAILABLE", "FAILED"] as const;
export type AnalysisStatus = (typeof analysisStatuses)[number];


export interface EvidenceFinding {
  title: string;
  detail: string;
  severity: "Critical" | "High" | "Medium" | "Low" | "Info";
  count?: number;
}

export interface EvidenceIndicator {
  type: string;
  value: string;
  count?: number;
}

export interface EvidenceTimelineEvent {
  timestamp: string;
  event: string;
  ip?: string;
  user?: string;
  status?: string;
}

export interface Evidence {
  id: string;
  ownerUserId: number;
  ownerEmail: string;
  workspaceId: string;
  originalFilename: string;
  safeFilename: string;
  mimeType: string;
  fileExtension: string;
  size: number;
  sha256: string;
  storagePath: string;
  evidenceType: EvidenceType;
  analysisStatus: AnalysisStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  analysisSummary: string;
  findings: EvidenceFinding[];
  indicators: EvidenceIndicator[];
  eventTimeline: EvidenceTimelineEvent[];
  isDemo: boolean;
  demoRevokedAt: Date | null;
  aiExplanationCache: {
    whyThisMatters: string;
    recommendedAction: string;
    responseSource: 'local-ai' | 'rule-based-fallback';
    model: string | null;
    generatedAt: string;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const evidenceSchema = new Schema<Evidence>(
  {
    id: { type: String, required: true, unique: true, index: true },
    ownerUserId: { type: Number, required: true, index: true },
    ownerEmail: { type: String, required: true, index: true },
    workspaceId: { type: String, default: "default-workspace", index: true },
    originalFilename: { type: String, required: true },
    safeFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileExtension: { type: String, default: "" },
    size: { type: Number, required: true },
    sha256: { type: String, required: true, index: true },
    storagePath: { type: String, required: true },
    evidenceType: { type: String, enum: evidenceTypes, default: "LOG" },
    analysisStatus: { type: String, enum: analysisStatuses, default: "PENDING" },
    riskScore: { type: Number, default: 0 },
    riskLevel: { type: String, enum: riskLevels, default: "LOW" },
    analysisSummary: { type: String, default: "" },
    findings: [
      {
        title: { type: String, required: true },
        detail: { type: String, required: true },
        severity: { type: String, default: "Info" },
        count: { type: Number, default: 1 },
      },
    ],
    indicators: [
      {
        type: { type: String, required: true },
        value: { type: String, required: true },
        count: { type: Number, default: 1 },
      },
    ],
    eventTimeline: [
      {
        timestamp: { type: String, required: true },
        event: { type: String, required: true },
        ip: { type: String, default: null },
        user: { type: String, default: null },
        status: { type: String, default: null },
      },
    ],
    isDemo: { type: Boolean, default: false, index: true },
    demoRevokedAt: { type: Date, default: null, index: true },
    aiExplanationCache: {
      type: {
        whyThisMatters: { type: String, default: '' },
        recommendedAction: { type: String, default: '' },
        responseSource: { type: String, enum: ['local-ai', 'rule-based-fallback'], default: 'rule-based-fallback' },
        model: { type: String, default: null },
        generatedAt: { type: String, default: null },
      },
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const EvidenceModel: Model<Evidence> =
  (mongoose.models.Evidence as Model<Evidence>) ||
  mongoose.model<Evidence>("Evidence", evidenceSchema);
