import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { and, eq, isNull } from "drizzle-orm";
import {
  db,
  securityAlertsTable,
  securityBlocksTable,
  securityIncidentsTable,
  usersTable,
  type User,
} from "@workspace/db";
import type { RiskEvaluationResult } from "./risk";
import { appendAuditBlock } from "./audit";
import { predictThreat, type MlFeatures } from "./ml";

function alertSeverity(score: number, mlPrediction: string | null) {
  if (score >= 80 || mlPrediction === "ATTACK") return "Critical" as const;
  if (score >= 60) return "High" as const;
  if (score >= 30) return "Medium" as const;
  return "Low" as const;
}

function mlFeaturesForRisk(evaluation: RiskEvaluationResult): MlFeatures {
  const suspicious = evaluation.riskFactors.filter((factor) => !factor.startsWith("known_")).length;
  return {
    flow_duration_ms: 900 + evaluation.riskScore * 20,
    total_fwd_packets: 10 + evaluation.riskScore,
    total_bwd_packets: 4 + suspicious * 3,
    flow_bytes_per_second: 8000 + evaluation.riskScore * 500,
    flow_packets_per_second: 18 + evaluation.riskScore / 4,
    fwd_packet_length_mean: 300 + evaluation.riskScore * 4,
    bwd_packet_length_mean: 180,
    syn_flag_count: suspicious,
    ack_flag_count: Math.max(0, 10 - suspicious),
    destination_port: evaluation.riskScore >= 70 ? 4444 : 443,
    failed_logins: evaluation.riskFactors.some((factor) => factor.startsWith("failed_logins")) ? 3 : 0,
    unique_destination_ips: Math.max(1, suspicious),
  };
}

export async function recordRiskSecurityEvent(input: {
  user: User;
  request: Request;
  evaluation: RiskEvaluationResult;
  eventType?: string;
  forceAlert?: boolean;
}): Promise<{ alertId: string | null; incidentId: string | null; mlPrediction: string }> {
  const shouldAlert =
    input.forceAlert ||
    input.evaluation.riskLevel === "HIGH" ||
    input.evaluation.riskLevel === "CRITICAL" ||
    input.evaluation.accessDecision === "DENY";
  if (!shouldAlert) return { alertId: null, incidentId: null, mlPrediction: "NOT_RUN" };

  let mlPrediction = "UNAVAILABLE";
  try {
    const prediction = await predictThreat(mlFeaturesForRisk(input.evaluation));
    if (typeof prediction.prediction === "string") mlPrediction = prediction.prediction;
  } catch {
    // A model outage must not replace the authoritative Zero Trust decision.
  }

  const severity = alertSeverity(input.evaluation.riskScore, mlPrediction);
  const alertId = `ALT-${randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date();
  const explanation = `Zero Trust scored ${input.evaluation.riskScore}/100 (${input.evaluation.riskLevel}) from ${input.evaluation.riskFactors.join(", ")}. ML result: ${mlPrediction}.`;
  await db.insert(securityAlertsTable).values({
    id: alertId,
    title: input.eventType === "CONTROLLED_DEMONSTRATION_EVENT" ? "Controlled demonstration event" : "High-risk access event",
    severity,
    source: mlPrediction === "ATTACK" ? "Zero Trust + ML threat detection" : "Zero Trust risk engine",
    user: input.user.email,
    userId: input.user.id,
    ip: input.evaluation.ipAddress,
    deviceIdentifier: input.evaluation.deviceIdentifier,
    time: "just now",
    status: "New",
    explanation,
    eventType: input.eventType ?? "HIGH_RISK_LOGIN",
    riskScore: input.evaluation.riskScore,
    riskLevel: input.evaluation.riskLevel,
    mlPrediction,
  });

  let incidentId: string | null = null;
  if (severity === "High" || severity === "Critical") {
    incidentId = `INC-${randomUUID().slice(0, 8).toUpperCase()}`;
    await db.insert(securityIncidentsTable).values({
      id: incidentId,
      alertId,
      title: severity === "Critical" ? "Critical access anomaly" : "Elevated access anomaly",
      severity,
      status: "Open",
      assignee: "Unassigned",
      createdAt: now.toISOString(),
      detectedAt: now,
      explanation,
    });
  }

  await appendAuditBlock({
    eventType: "SECURITY_ALERT_CREATED",
    actorUserId: input.user.id,
    eventData: { alertId, incidentId, eventType: input.eventType ?? "HIGH_RISK_LOGIN", severity, riskScore: input.evaluation.riskScore, mlPrediction },
  });
  return { alertId, incidentId, mlPrediction };
}

export async function blockUser(input: { userId: number; adminUserId: number; reason: string }) {
  const [user] = await db
    .update(usersTable)
    .set({ isBlocked: true, blockedAt: new Date(), blockedReason: input.reason.slice(0, 500) })
    .where(eq(usersTable.id, input.userId))
    .returning({ id: usersTable.id, email: usersTable.email });
  if (!user) return null;
  await db.insert(securityBlocksTable).values({
    blockType: "USER",
    userId: input.userId,
    reason: input.reason.slice(0, 500),
    createdByUserId: input.adminUserId,
  });
  await appendAuditBlock({
    eventType: "USER_BLOCKED",
    actorUserId: input.adminUserId,
    createdByUserId: input.adminUserId,
    eventData: { blockedUserId: input.userId, reason: input.reason },
  });
  return user;
}

export async function blockIp(input: { ipAddress: string; adminUserId: number; reason: string }) {
  const ipAddress = input.ipAddress.trim();
  const [existing] = await db
    .select({ id: securityBlocksTable.id })
    .from(securityBlocksTable)
    .where(and(eq(securityBlocksTable.blockType, "IP"), eq(securityBlocksTable.ipAddress, ipAddress), isNull(securityBlocksTable.revokedAt)))
    .limit(1);
  if (existing) return { id: existing.id, ipAddress };
  const [block] = await db
    .insert(securityBlocksTable)
    .values({
      blockType: "IP",
      ipAddress,
      reason: input.reason.slice(0, 500),
      createdByUserId: input.adminUserId,
    })
    .returning({ id: securityBlocksTable.id });
  await appendAuditBlock({
    eventType: "IP_BLOCKED",
    actorUserId: input.adminUserId,
    createdByUserId: input.adminUserId,
    eventData: { ipAddress, reason: input.reason },
  });
  return { id: block.id, ipAddress };
}