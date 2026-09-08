import { Router, type IRouter } from "express";
import { db, securityAlertsTable, securityIncidentsTable } from "@workspace/db";
import { SimulateAttackResponse } from "@workspace/api-zod";
import { requireAdmin } from "../lib/auth";
import { appendAuditBlock, verifyChainIntegrity } from "../lib/audit";

const router: IRouter = Router();

router.post("/admin/simulate-attack", requireAdmin, async (_request, response): Promise<void> => {
  const alert = {
    id: `ALT-${Date.now().toString().slice(-4)}`,
    title: "Coordinated access anomaly",
    severity: "Critical" as const,
    source: "TRINETRA AI correlation",
    user: "simulated.operator",
    ip: "185.22.14.7",
    time: "just now",
    status: "New" as const,
    explanation: "A valid identity, unfamiliar device, and hostile IP converged within one privileged session.",
  };
  const incident = {
    id: `INC-${Date.now().toString().slice(-4)}`,
    title: "Coordinated privileged access anomaly",
    severity: "Critical" as const,
    status: "Open" as const,
    assignee: "Unassigned",
    createdAt: "Just now",
    explanation: alert.explanation,
  };
  await db.insert(securityAlertsTable).values(alert);
  await db.insert(securityIncidentsTable).values(incident);
  const auditBlock = await appendAuditBlock({
    eventType: "CONTROLLED_ATTACK_SIMULATION",
    actorUserId: response.locals.user?.id,
    createdByUserId: response.locals.user?.id,
    eventData: { alertId: alert.id, incidentId: incident.id, demonstration: true },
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

export default router;