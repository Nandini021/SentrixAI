import { Router, type IRouter } from "express";
import { asc, count, desc, eq, max } from "drizzle-orm";
import { db, auditBlocksTable, riskEvaluationsTable, securityAlertsTable, securityIncidentsTable } from "@workspace/db";
import {
  GetDashboardSummaryResponse,
  ListAlertsResponse,
  ListAuditBlocksResponse,
  ListIncidentsResponse,
  ListRiskEvaluationsResponse,
  UpdateAlertStatusBody,
  UpdateAlertStatusParams,
  UpdateAlertStatusResponse,
  UpdateIncidentStatusBody,
  UpdateIncidentStatusParams,
  UpdateIncidentStatusResponse,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../lib/auth";
import { appendAuditBlock, getAuditChain } from "../lib/audit";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/workspace/summary", async (_request, response): Promise<void> => {
  const [alertCounts, incidentCounts, latestRisk] = await Promise.all([
    db.select({ value: count() }).from(securityAlertsTable).where(eq(securityAlertsTable.status, "New")),
    db.select({ value: count() }).from(securityIncidentsTable).where(eq(securityIncidentsTable.status, "Open")),
    db.select({ value: max(riskEvaluationsTable.riskScore) }).from(riskEvaluationsTable),
  ]);
  const overallRisk = Math.min(100, Number(latestRisk[0]?.value ?? 0));
  response.json(
    GetDashboardSummaryResponse.parse({
      overallRisk,
      trustScore: 100 - overallRisk,
      activeAlerts: Number(alertCounts[0]?.value ?? 0),
      openIncidents: Number(incidentCounts[0]?.value ?? 0),
      lastPolicyEvaluation: new Date().toISOString(),
    }),
  );
});

router.get("/workspace/alerts", async (_request, response): Promise<void> => {
  const rows = await db.select().from(securityAlertsTable).orderBy(desc(securityAlertsTable.createdAt));
  response.json(ListAlertsResponse.parse(rows.map((row) => ({
    id: row.id,
    title: row.title,
    severity: row.severity,
    source: row.source,
    user: row.user,
    ip: row.ip,
    time: row.time,
    status: row.status,
    explanation: row.explanation,
  }))));
});

router.get("/workspace/risk-evaluations", async (_request, response): Promise<void> => {
  const rows = await db.select().from(riskEvaluationsTable).orderBy(desc(riskEvaluationsTable.createdAt)).limit(50);
  response.json(
    ListRiskEvaluationsResponse.parse(
      rows.map((evaluation) => ({
        id: evaluation.id,
        userId: evaluation.userId,
        sessionId: evaluation.sessionId,
        deviceIdentifier: evaluation.deviceIdentifier,
        ipAddress: evaluation.ipAddress,
        riskScore: evaluation.riskScore,
        riskLevel: evaluation.riskLevel,
        accessDecision: evaluation.accessDecision,
        riskFactors: evaluation.riskFactors,
        timestamp: evaluation.createdAt.toISOString(),
      })),
    ),
  );
});

router.patch("/workspace/alerts/:id", requireAdmin, async (request, response): Promise<void> => {
  const params = UpdateAlertStatusParams.safeParse(request.params);
  const body = UpdateAlertStatusBody.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ error: "Invalid alert update." });
    return;
  }
  const [updated] = await db
    .update(securityAlertsTable)
    .set({ status: body.data.status })
    .where(eq(securityAlertsTable.id, params.data.id))
    .returning();
  if (!updated) {
    response.status(404).json({ error: "Alert not found." });
    return;
  }
  await appendAuditBlock({
    eventType: "ALERT_STATUS_UPDATED",
    actorUserId: response.locals.user?.id,
    eventData: { alertId: updated.id, status: updated.status },
  });
  response.json(UpdateAlertStatusResponse.parse(updated));
});

router.get("/workspace/incidents", async (_request, response): Promise<void> => {
  const rows = await db.select().from(securityIncidentsTable).orderBy(asc(securityIncidentsTable.id));
  response.json(ListIncidentsResponse.parse(rows.map((row) => ({
    id: row.id,
    title: row.title,
    severity: row.severity,
    status: row.status,
    assignee: row.assignee,
    createdAt: row.createdAt,
    explanation: row.explanation,
  }))));
});

router.patch("/workspace/incidents/:id", requireAdmin, async (request, response): Promise<void> => {
  const params = UpdateIncidentStatusParams.safeParse(request.params);
  const body = UpdateIncidentStatusBody.safeParse(request.body);
  if (!params.success || !body.success) {
    response.status(400).json({ error: "Invalid incident update." });
    return;
  }
  const [updated] = await db
    .update(securityIncidentsTable)
    .set({ status: body.data.status })
    .where(eq(securityIncidentsTable.id, params.data.id))
    .returning();
  if (!updated) {
    response.status(404).json({ error: "Incident not found." });
    return;
  }
  await appendAuditBlock({
    eventType: "INCIDENT_STATUS_UPDATED",
    actorUserId: response.locals.user?.id,
    eventData: { incidentId: updated.id, status: updated.status },
  });
  response.json(UpdateIncidentStatusResponse.parse(updated));
});

router.get("/workspace/audit-blocks", async (_request, response): Promise<void> => {
  const rows = await db.select().from(auditBlocksTable).orderBy(desc(auditBlocksTable.index)).limit(50);
  response.json(ListAuditBlocksResponse.parse(rows.map((row) => ({
    index: row.index,
    event: row.eventType,
    actor: row.actor,
    timestamp: row.timestamp,
    previousHash: row.previousHash,
    hash: row.currentHash || row.hash,
    verified: row.verified,
  }))));
});

router.get("/workspace/audit-chain", async (_request, response): Promise<void> => {
  response.json(await getAuditChain());
});

export default router;