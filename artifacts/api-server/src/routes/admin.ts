import { Router, type IRouter } from "express";
import { isIP } from "node:net";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db, securityAlertsTable, securityBlocksTable, securityIncidentsTable } from "@workspace/db";
import { SimulateAttackResponse } from "@workspace/api-zod";
import { requireAdmin } from "../lib/auth";
import { appendAuditBlock, verifyChainIntegrity } from "../lib/audit";
import { mlFeatureNames, predictThreat, threatModelMetadata, trainThreatModel, type MlFeatures } from "../lib/ml";
import { blockIp, blockUser, recordRiskSecurityEvent } from "../lib/security-events";
import { persistRiskEvaluation } from "../lib/risk";

const router: IRouter = Router();

const mlFeaturesSchema = z.object(
  Object.fromEntries(mlFeatureNames.map((name) => [name, z.number().finite()])) as Record<
    (typeof mlFeatureNames)[number],
    z.ZodNumber
  >,
).strict();
const statusSchema = z.object({ status: z.string().min(1).max(40), assignedAdmin: z.number().int().positive().optional() }).strict();
const reasonSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();

router.post("/admin/simulate-attack", requireAdmin, async (_request, response): Promise<void> => {
  const admin = response.locals.user;
  if (!admin) {
    response.status(401).json({ error: "Authentication required." });
    return;
  }
  const simulatedIp = "185.22.14.7";
  const evaluation = {
    userId: admin.id,
    sessionId: response.locals.sessionId ?? null,
    deviceIdentifier: "controlled-demo-device",
    ipAddress: simulatedIp,
    riskScore: 96,
    riskLevel: "CRITICAL" as const,
    accessDecision: "DENY" as const,
    riskFactors: ["new_device", "new_ip", "failed_logins_3", "suspicious_activity", "unusual_access_time_utc"],
    timestamp: new Date(),
  };
  await persistRiskEvaluation(evaluation, response.locals.sessionId ?? null);
  const pipeline = await recordRiskSecurityEvent({
    user: admin,
    request: _request,
    evaluation,
    eventType: "CONTROLLED_DEMONSTRATION_EVENT",
    forceAlert: true,
  });
  await blockIp({ ipAddress: simulatedIp, adminUserId: admin.id, reason: "Controlled demonstration event containment" });
  const [alert] = pipeline.alertId
    ? await db.select().from(securityAlertsTable).where(eq(securityAlertsTable.id, pipeline.alertId)).limit(1)
    : [];
  const [incident] = pipeline.incidentId
    ? await db.select().from(securityIncidentsTable).where(eq(securityIncidentsTable.id, pipeline.incidentId)).limit(1)
    : [];
  if (!alert || !incident) {
    response.status(503).json({ error: "Controlled demonstration pipeline did not create its records." });
    return;
  }
  const auditBlock = await appendAuditBlock({
    eventType: "CONTROLLED_ATTACK_SIMULATION",
    actorUserId: admin.id,
    createdByUserId: admin.id,
    eventData: { alertId: alert.id, incidentId: incident.id, ipAddress: simulatedIp, demonstration: true },
  });
  response.json(SimulateAttackResponse.parse({
    message: "Attack simulation contained.", alert, incident,
    auditBlock: { index: auditBlock.index, event: "Attack simulation blocked", actor: "response-orchestrator",
      timestamp: "just now", previousHash: auditBlock.previousHash, hash: auditBlock.currentHash, verified: true },
  }));
});

router.get("/admin/audit/verify", requireAdmin, async (_request, response): Promise<void> => {
  response.json(await verifyChainIntegrity());
});

router.get("/admin/alerts", requireAdmin, async (_request, response): Promise<void> => {
  response.json(await db.select().from(securityAlertsTable).orderBy(desc(securityAlertsTable.createdAt)));
});

router.get("/admin/alerts/:id", requireAdmin, async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  const [alert] = await db.select().from(securityAlertsTable).where(eq(securityAlertsTable.id, id)).limit(1);
  if (!alert) {
    response.status(404).json({ error: "Alert not found." });
    return;
  }
  response.json(alert);
});

router.patch("/admin/alerts/:id", requireAdmin, async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  const parsed = statusSchema.safeParse(request.body);
  if (!parsed.success || !["New", "Acknowledged", "Escalated", "Resolved", "False Positive"].includes(parsed.data.status)) {
    response.status(400).json({ error: "Invalid alert status." });
    return;
  }
  const [updated] = await db
    .update(securityAlertsTable)
    .set({
      status: parsed.data.status as "New" | "Acknowledged" | "Escalated" | "Resolved" | "False Positive",
      assignedAdmin: parsed.data.assignedAdmin ?? response.locals.user?.id,
      resolvedAt: parsed.data.status === "Resolved" || parsed.data.status === "False Positive" ? new Date() : null,
    })
    .where(eq(securityAlertsTable.id, id))
    .returning();
  if (!updated) {
    response.status(404).json({ error: "Alert not found." });
    return;
  }
  await appendAuditBlock({
    eventType: "ALERT_STATUS_UPDATED",
    actorUserId: response.locals.user?.id,
    createdByUserId: response.locals.user?.id,
    eventData: { alertId: updated.id, status: updated.status },
  });
  response.json(updated);
});

router.get("/admin/incidents", requireAdmin, async (_request, response): Promise<void> => {
  response.json(await db.select().from(securityIncidentsTable).orderBy(desc(securityIncidentsTable.detectedAt)));
});

router.get("/admin/incidents/:id", requireAdmin, async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  const [incident] = await db.select().from(securityIncidentsTable).where(eq(securityIncidentsTable.id, id)).limit(1);
  if (!incident) {
    response.status(404).json({ error: "Incident not found." });
    return;
  }
  response.json(incident);
});

router.patch("/admin/incidents/:id", requireAdmin, async (request, response): Promise<void> => {
  const id = Array.isArray(request.params.id) ? request.params.id[0] : request.params.id;
  const parsed = statusSchema.safeParse(request.body);
  if (!parsed.success || !["Open", "Investigating", "Contained", "Resolved", "False Positive"].includes(parsed.data.status)) {
    response.status(400).json({ error: "Invalid incident status." });
    return;
  }
  const [updated] = await db
    .update(securityIncidentsTable)
    .set({
      status: parsed.data.status as "Open" | "Investigating" | "Contained" | "Resolved" | "False Positive",
      assignee: parsed.data.assignedAdmin ? String(parsed.data.assignedAdmin) : response.locals.user?.email ?? "Unassigned",
      resolvedAt: parsed.data.status === "Resolved" || parsed.data.status === "False Positive" ? new Date() : null,
    })
    .where(eq(securityIncidentsTable.id, id))
    .returning();
  if (!updated) {
    response.status(404).json({ error: "Incident not found." });
    return;
  }
  await appendAuditBlock({
    eventType: "INCIDENT_STATUS_UPDATED",
    actorUserId: response.locals.user?.id,
    createdByUserId: response.locals.user?.id,
    eventData: { incidentId: updated.id, status: updated.status },
  });
  response.json(updated);
});

router.post("/admin/users/:id/block", requireAdmin, async (request, response): Promise<void> => {
  const parsed = reasonSchema.safeParse(request.body);
  const userId = Number(request.params.id);
  if (!parsed.success || !Number.isInteger(userId) || userId <= 0 || !response.locals.user) {
    response.status(400).json({ error: "Provide a valid user id and reason." });
    return;
  }
  const blocked = await blockUser({ userId, adminUserId: response.locals.user.id, reason: parsed.data.reason });
  if (!blocked) {
    response.status(404).json({ error: "User not found." });
    return;
  }
  response.json({ blocked: true, user: blocked });
});

router.post("/admin/ips/block", requireAdmin, async (request, response): Promise<void> => {
  const parsed = reasonSchema.extend({ ipAddress: z.string().trim().min(3).max(120) }).safeParse(request.body);
  if (!parsed.success || !response.locals.user || isIP(parsed.data.ipAddress) === 0) {
    response.status(400).json({ error: "Provide a valid IP address and reason." });
    return;
  }
  response.json(await blockIp({ ipAddress: parsed.data.ipAddress, adminUserId: response.locals.user.id, reason: parsed.data.reason }));
});

router.get("/admin/blocks", requireAdmin, async (_request, response): Promise<void> => {
  response.json(await db.select().from(securityBlocksTable).orderBy(desc(securityBlocksTable.createdAt)));
});

router.get("/admin/ml/metadata", requireAdmin, async (_request, response): Promise<void> => {
  try {
    response.json(await threatModelMetadata());
  } catch {
    response.status(503).json({ error: "Threat detection model is unavailable." });
  }
});

router.post("/admin/ml/train", requireAdmin, async (_request, response): Promise<void> => {
  try {
    response.json(await trainThreatModel());
  } catch {
    response.status(503).json({ error: "Threat detection model could not be trained." });
  }
});

router.post("/admin/ml/predict", requireAdmin, async (request, response): Promise<void> => {
  const parsed = mlFeaturesSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Provide all validated numeric traffic features." });
    return;
  }
  try {
    const prediction = await predictThreat(parsed.data as MlFeatures);
    response.json(prediction);
  } catch {
    response.status(503).json({ error: "Threat detection model is unavailable." });
  }
});

export default router;