import mongoose, { Schema, type Document, type Model } from "mongoose";
import { getNextSequence } from "../counter";
import { riskLevels, type RiskLevel } from "./securityAlert";

export const accessDecisions = ["ALLOW", "ALLOW_MONITOR", "RESTRICT", "DENY"] as const;
export type AccessDecision = (typeof accessDecisions)[number];

export interface RiskFactorItem {
  label: string;
  key: string;
  weight: number;
  detail: string | null;
}

export interface RiskEvaluation {
  id: number;
  userId: number | null;
  sessionId: number | null;
  deviceIdentifier: string;
  ipAddress: string;
  riskScore: number;
  riskLevel: RiskLevel;
  accessDecision: AccessDecision;
  riskFactors: string[];
  factors: RiskFactorItem[];
  isDemo: boolean;
  createdAt: Date;
}

export type InsertRiskEvaluation = Omit<RiskEvaluation, "id" | "createdAt"> & {
  createdAt?: Date;
};

export interface RiskEvaluationDocument extends Omit<RiskEvaluation, "id">, Document {
  id: number;
}

const riskEvaluationSchema = new Schema<RiskEvaluationDocument>(
  {
    id: { type: Number, unique: true, index: true },
    userId: { type: Number, default: null, index: true },
    sessionId: { type: Number, default: null },
    deviceIdentifier: { type: String, required: true },
    ipAddress: { type: String, required: true, index: true },
    riskScore: { type: Number, required: true, index: true },
    riskLevel: { type: String, enum: riskLevels, required: true, index: true },
    accessDecision: { type: String, enum: accessDecisions, required: true },
    riskFactors: { type: [String], default: [] },
    factors: {
      type: [
        {
          label: { type: String, required: true },
          key: { type: String, required: true },
          weight: { type: Number, required: true },
          detail: { type: String, default: null },
        },
      ],
      default: [],
    },
    isDemo: { type: Boolean, default: false, index: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

riskEvaluationSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("risk_evaluations");
  }
});

export const RiskEvaluationModel: Model<RiskEvaluationDocument> =
  (mongoose.models.RiskEvaluation as Model<RiskEvaluationDocument>) ||
  mongoose.model<RiskEvaluationDocument>("RiskEvaluation", riskEvaluationSchema);
