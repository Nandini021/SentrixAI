import type { Request } from "express";
import {
  UserModel,
  SessionModel,
  LoginAuditEventModel,
  RiskEvaluationModel,
  SecurityAlertModel,
  SecurityBlockModel,
  type User,
} from "@workspace/db";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type AccessDecision = "ALLOW" | "ALLOW_MONITOR" | "RESTRICT" | "DENY";

export type RiskEvaluationResult = {
  userId: number;
  sessionId: number | null;
  deviceIdentifier: string;
  ipAddress: string;
  riskScore: number;
  riskLevel: RiskLevel;
  accessDecision: AccessDecision;
  riskFactors: string[];
  timestamp: Date;
};

function envNumber(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

export const riskConfig = {
  lowMax: envNumber("RISK_LOW_MAX", 29),
  mediumMax: envNumber("RISK_MEDIUM_MAX", 59),
  highMax: envNumber("RISK_HIGH_MAX", 79),
  weights: {
    blocked: envNumber("RISK_WEIGHT_BLOCKED", 100),
    newDevice: envNumber("RISK_WEIGHT_NEW_DEVICE", 16),
    newIp: envNumber("RISK_WEIGHT_NEW_IP", 16),
    failedLogin: envNumber("RISK_WEIGHT_FAILED_LOGIN", 12),
    suspiciousActivity: envNumber("RISK_WEIGHT_SUSPICIOUS_ACTIVITY", 24),
    unusualAccessTime: envNumber("RISK_WEIGHT_UNUSUAL_ACCESS_TIME", 8),
    priorHighRisk: envNumber("RISK_WEIGHT_PRIOR_HIGH_RISK", 10),
    inactiveAccount: envNumber("RISK_WEIGHT_INACTIVE_ACCOUNT", 100),
  },
};

export function classifyRisk(score: number): RiskLevel {
  if (score <= riskConfig.lowMax) return "LOW";
  if (score <= riskConfig.mediumMax) return "MEDIUM";
  if (score <= riskConfig.highMax) return "HIGH";
  return "CRITICAL";
}

export function decisionForRisk(level: RiskLevel): AccessDecision {
  if (level === "LOW") return "ALLOW";
  if (level === "MEDIUM") return "ALLOW_MONITOR";
  if (level === "HIGH") return "RESTRICT";
  return "DENY";
}

function requestDeviceIdentifier(request: Request): string {
  return (
    request.get("x-device-id")?.trim().slice(0, 240) ||
    request.get("sec-ch-ua")?.trim().slice(0, 240) ||
    request.get("user-agent")?.trim().slice(0, 240) ||
    "unknown-device"
  );
}

function requestIpAddress(request: Request): string {
  return request.ip?.trim().slice(0, 120) || "unknown-ip";
}

export async function evaluateLoginRisk(user: User, request: Request): Promise<RiskEvaluationResult> {
  const deviceIdentifier = requestDeviceIdentifier(request);
  const ipAddress = requestIpAddress(request);
  const now = new Date();
  const recentWindow = new Date(now.getTime() - 15 * 60 * 1000);

  const [
    knownDevice,
    knownIp,
    failedAttempts,
    failedIpAttempts,
    suspiciousActivity,
    previousRisk,
    activeUserBlock,
    activeIpBlock,
  ] =
    await Promise.all([
      SessionModel.findOne({ userId: user.id, deviceIdentifier }).limit(1).lean(),
      SessionModel.findOne({ userId: user.id, ipAddress }).limit(1).lean(),
      LoginAuditEventModel.countDocuments({
        userId: user.id,
        eventType: "LOGIN",
        success: "false",
        createdAt: { $gte: recentWindow },
      }),
      LoginAuditEventModel.countDocuments({
        $or: [{ userId: user.id }, { ipAddress }],
        eventType: "LOGIN",
        success: "false",
        createdAt: { $gte: recentWindow },
      }),
      SecurityAlertModel.countDocuments({
        status: { $ne: "Resolved" },
        $or: [{ ip: ipAddress }, { user: user.email }],
      }),
      RiskEvaluationModel.findOne({ userId: user.id })
        .sort({ createdAt: -1 })
        .limit(1)
        .lean(),
      SecurityBlockModel.findOne({
        blockType: "USER",
        userId: user.id,
        revokedAt: null,
      }).limit(1).lean(),
      SecurityBlockModel.findOne({
        blockType: "IP",
        ipAddress,
        revokedAt: null,
      }).limit(1).lean(),
    ]);

  const riskFactors: string[] = [];
  let riskScore = 0;
  const blockedUser = user.isBlocked || !!activeUserBlock;
  const blockedIp = !!activeIpBlock;
  const unusualAccessTime = now.getUTCHours() < 6 || now.getUTCHours() >= 22;

  if (blockedUser) {
    riskScore += riskConfig.weights.blocked;
    riskFactors.push("account_blocked");
  }
  if (blockedIp) {
    riskScore += riskConfig.weights.blocked;
    riskFactors.push("ip_blocked");
  }
  if (!user.isActive) {
    riskScore += riskConfig.weights.inactiveAccount;
    riskFactors.push("inactive_account");
  }
  if (!knownDevice) {
    riskScore += riskConfig.weights.newDevice;
    riskFactors.push("new_device");
  }
  if (!knownIp) {
    riskScore += riskConfig.weights.newIp;
    riskFactors.push("new_ip");
  }
  if (failedAttempts > 0) {
    riskScore += Math.min(failedAttempts, 3) * riskConfig.weights.failedLogin;
    riskFactors.push(`failed_logins_${failedAttempts}`);
  }
  if (suspiciousActivity > 0) {
    riskScore += riskConfig.weights.suspiciousActivity;
    riskFactors.push(`active_alerts_${suspiciousActivity}`);
  }
  if (unusualAccessTime) {
    riskScore += riskConfig.weights.unusualAccessTime;
    riskFactors.push("unusual_access_time_utc");
  }
  // @ts-ignore - Migration type resolution issue
  const previousRiskScore = (previousRisk as any)?.riskScore ?? 0;
  if (previousRiskScore >= riskConfig.mediumMax) {
    riskScore += riskConfig.weights.priorHighRisk;
    riskFactors.push("prior_elevated_risk");
  }
  if (riskFactors.length === 0) riskFactors.push("known_identity_and_context");

  const boundedScore = Math.min(100, Math.max(0, Math.round(riskScore)));
  const riskLevel = classifyRisk(boundedScore);
  return {
    userId: user.id,
    sessionId: null,
    deviceIdentifier,
    ipAddress,
    riskScore: boundedScore,
    riskLevel,
    accessDecision: decisionForRisk(riskLevel),
    riskFactors,
    timestamp: now,
  };
}

export async function persistRiskEvaluation(
  evaluation: RiskEvaluationResult,
  sessionId: number | null,
): Promise<RiskEvaluationResult> {
  const saved = await RiskEvaluationModel.create({
    userId: evaluation.userId,
    sessionId,
    deviceIdentifier: evaluation.deviceIdentifier,
    ipAddress: evaluation.ipAddress,
    riskScore: evaluation.riskScore,
    riskLevel: evaluation.riskLevel,
    accessDecision: evaluation.accessDecision,
    riskFactors: evaluation.riskFactors,
    createdAt: evaluation.timestamp,
  });
  return {
    ...evaluation,
    sessionId: saved.sessionId,
    timestamp: saved.createdAt,
  };
}

export function riskEvaluationResponse(evaluation: {
  id?: number;
  userId: number | null;
  sessionId: number | null;
  deviceIdentifier: string;
  ipAddress: string;
  riskScore: number;
  riskLevel: RiskLevel;
  accessDecision: AccessDecision;
  riskFactors: string[];
  createdAt: Date;
}) {
  return {
    id: evaluation.id,
    userId: evaluation.userId,
    sessionId: evaluation.sessionId,
    deviceIdentifier: evaluation.deviceIdentifier,
    ipAddress: evaluation.ipAddress,
    riskScore: evaluation.riskScore,
    riskLevel: evaluation.riskLevel,
    accessDecision: evaluation.accessDecision,
    riskFactors: evaluation.riskFactors,
    timestamp: evaluation.createdAt?.toISOString() || new Date().toISOString(),
  };
}

export async function evaluateResourceAccessRisk(user: User, request: Request, resourceId: string, resourceType: string): Promise<RiskEvaluationResult> {
  const deviceIdentifier = requestDeviceIdentifier(request);
  const ipAddress = requestIpAddress(request);
  const now = new Date();
  const recentWindow = new Date(now.getTime() - 15 * 60 * 1000);

  const [
    knownDevice,
    knownIp,
    failedAttempts,
    failedIpAttempts,
    suspiciousActivity,
    previousRisk,
    activeUserBlock,
    activeIpBlock,
  ] =
    await Promise.all([
      SessionModel.findOne({ userId: user.id, deviceIdentifier }).limit(1).lean(),
      SessionModel.findOne({ userId: user.id, ipAddress }).limit(1).lean(),
      LoginAuditEventModel.countDocuments({
        userId: user.id,
        eventType: "LOGIN",
        success: "false",
        createdAt: { $gte: recentWindow },
      }),
      LoginAuditEventModel.countDocuments({
        $or: [{ userId: user.id }, { ipAddress }],
        eventType: "LOGIN",
        success: "false",
        createdAt: { $gte: recentWindow },
      }),
      SecurityAlertModel.countDocuments({
        status: { $ne: "Resolved" },
        $or: [{ ip: ipAddress }, { user: user.email }],
      }),
      RiskEvaluationModel.findOne({ userId: user.id })
        .sort({ createdAt: -1 })
        .limit(1)
        .lean(),
      SecurityBlockModel.findOne({
        blockType: "USER",
        userId: user.id,
        revokedAt: null,
      }).limit(1).lean(),
      SecurityBlockModel.findOne({
        blockType: "IP",
        ipAddress,
        revokedAt: null,
      }).limit(1).lean(),
    ]);

  const riskFactors: string[] = [];
  let riskScore = 0;
  const blockedUser = user.isBlocked || !!activeUserBlock;
  const blockedIp = !!activeIpBlock;

  if (blockedUser) {
    riskScore += riskConfig.weights.blocked;
    riskFactors.push("account_blocked");
  }
  if (blockedIp) {
    riskScore += riskConfig.weights.blocked;
    riskFactors.push("ip_blocked");
  }
  if (!user.isActive) {
    riskScore += riskConfig.weights.inactiveAccount;
    riskFactors.push("inactive_account");
  }
  if (!knownDevice) {
    riskScore += riskConfig.weights.newDevice;
    riskFactors.push("new_device");
  }
  if (!knownIp) {
    riskScore += riskConfig.weights.newIp;
    riskFactors.push("new_ip");
  }
  if (failedAttempts > 0) {
    riskScore += Math.min(failedAttempts, 3) * riskConfig.weights.failedLogin;
    riskFactors.push(`failed_logins_${failedAttempts}`);
  }
  if (suspiciousActivity > 0) {
    riskScore += riskConfig.weights.suspiciousActivity;
    riskFactors.push(`active_alerts_${suspiciousActivity}`);
  }
  // @ts-ignore - Migration type resolution issue
  const previousRiskScore = (previousRisk as any)?.riskScore ?? 0;
  if (previousRiskScore >= riskConfig.mediumMax) {
    riskScore += riskConfig.weights.priorHighRisk;
    riskFactors.push("prior_elevated_risk");
  }
  riskFactors.push(`resource_access_${resourceType}`);
  riskScore += 10; // Base risk for resource access

  const boundedScore = Math.min(100, Math.max(0, Math.round(riskScore)));
  const riskLevel = classifyRisk(boundedScore);
  return {
    userId: user.id,
    sessionId: null,
    deviceIdentifier,
    ipAddress,
    riskScore: boundedScore,
    riskLevel,
    accessDecision: decisionForRisk(riskLevel),
    riskFactors,
    timestamp: now,
  };
}