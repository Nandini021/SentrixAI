import { Router, type IRouter } from "express";
import { AuditBlockModel, RiskEvaluationModel, SecurityAlertModel, SecurityIncidentModel } from "@workspace/db";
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
    SecurityAlertModel.countDocuments({ status: "New" }),
    SecurityIncidentModel.countDocuments({ status: "Open" }),
    RiskEvaluationModel.findOne().sort({ riskScore: -1 }).limit(1).lean(),
  ]);
  const overallRisk = Math.min(100, Number(latestRisk?.riskScore ?? 0));
  response.json(
    GetDashboardSummaryResponse.parse({
      overallRisk,
      trustScore: 100 - overallRisk,
      activeAlerts: alertCounts,
      openIncidents: incidentCounts,
      lastPolicyEvaluation: new Date().toISOString(),
    }),
  );
});

router.get("/workspace/alerts", async (_request, response): Promise<void> => {
  const rows = await SecurityAlertModel.find().sort({ createdAt: -1 }).lean();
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
  const rows = await RiskEvaluationModel.find().sort({ createdAt: -1 }).limit(50).lean();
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
        timestamp: evaluation.createdAt?.toISOString() || new Date().toISOString(),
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
  const updated = await SecurityAlertModel.findOneAndUpdate(
    { id: params.data.id },
    { status: body.data.status },
    { new: true }
  ).lean();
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
  const rows = await SecurityIncidentModel.find().sort({ id: 1 }).lean();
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
  const updated = await SecurityIncidentModel.findOneAndUpdate(
    { id: params.data.id },
    { status: body.data.status },
    { new: true }
  ).lean();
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
  const rows = await AuditBlockModel.find().sort({ index: -1 }).limit(50).lean();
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