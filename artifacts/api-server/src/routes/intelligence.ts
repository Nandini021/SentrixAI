import { isIP } from "node:net";
import { Router, type IRouter } from "express";
import { and, desc, eq, gte, ilike, lte } from "drizzle-orm";
import { z } from "zod";
import { complianceControlsTable, db, securityAlertsTable, riskEvaluationsTable } from "@workspace/db";
import { requireAdmin } from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";

const router: IRouter = Router();
router.use(requireAdmin);

const defaultControls = [
  ["AUTH-01", "Authentication", "Password policy", "Passwords have minimum length and are hashed server-side."],
  ["AUTH-02", "Authentication", "Session cookies", "Sessions use opaque, httpOnly cookies with expiry."],
  ["ACC-01", "Access Control", "Server authorization", "Administrative operations are checked on the server."],
  ["LOG-01", "Logging", "Security audit trail", "Meaningful security actions are recorded in the tamper-evident chain."],
  ["INC-01", "Incident Response", "Alert and incident workflow", "High-risk events can create alerts and incidents for review."],
  ["MON-01", "Monitoring", "Risk monitoring", "Zero Trust risk evaluations are retained for investigation."],
] as const;

async function ensureControls() {
  const existing = await db.select({ controlId: complianceControlsTable.controlId }).from(complianceControlsTable);
  if (existing.length > 0) return;
  await db.insert(complianceControlsTable).values(
    defaultControls.map(([controlId, category, title, description]) => ({ controlId, category, title, description, status: "NOT_CHECKED" as const, evidenceNotes: "" })),
  );
}

router.post("/admin/trinetra/explain", async (request, response): Promise<void> => {
  const parsed = z.object({
    alertType: z.string().max(120).optional(),
    severity: z.string().max(40).optional(),
    riskScore: z.number().int().min(0).max(100).optional(),
    riskLevel: z.string().max(40).optional(),
    riskFactors: z.array(z.string().max(120)).max(20).optional(),
    mlPrediction: z.string().max(40).optional(),
    incidentStatus: z.string().max(40).optional(),
    question: z.string().trim().max(1000).optional(),
  }).safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid security context." });
    return;
  }
  const context = parsed.data;
  const score = context.riskScore ?? 0;
  const factors = context.riskFactors?.length ? context.riskFactors.join(", ") : "no additional factors recorded";
  const explanation = score >= 80
    ? `This is a critical event because the Zero Trust score is ${score}/100. The recorded factors are ${factors}.`
    : score >= 60
      ? `This event needs administrator review because the Zero Trust score is ${score}/100 and the recorded factors are ${factors}.`
      : `The current event has a Zero Trust score of ${score}/100. The recorded context is ${factors}.`;
  const recommendation = score >= 60
    ? "Contain the source IP, review the session timeline, and preserve evidence before remediation."
    : "Continue monitoring and verify that the device and network context remain expected.";
  response.json({
    assistant: "TRINETRA AI",
    product: "SentrixAI Security Intelligence",
    mode: "RULE-BASED FALLBACK",
    serviceStatus: "NOT CONFIGURED",
    whyThisMatters: explanation,
    riskFactors: context.riskFactors ?? [],
    recommendedAction: recommendation,
    question: context.question ?? null,
    context: {
      alertType: context.alertType ?? null,
      severity: context.severity ?? null,
      riskScore: score,
      riskLevel: context.riskLevel ?? null,
      mlPrediction: context.mlPrediction ?? null,
      incidentStatus: context.incidentStatus ?? null,
    },
  });
});

router.get("/admin/threat-intelligence/ip", async (request, response): Promise<void> => {
  const ip = typeof request.query.ip === "string" ? request.query.ip.trim() : "";
  if (!ip || isIP(ip) === 0) {
    response.status(400).json({ error: "Provide a valid IPv4 or IPv6 address." });
    return;
  }
  const apiKey = process.env.ABUSEIPDB_API_KEY;
  if (!apiKey) {
    response.json({ configured: false, message: "Threat intelligence provider not configured.", ip });
    return;
  }
  try {
    const result = await fetch(`https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}`, {
      headers: { Accept: "application/json", Key: apiKey },
      signal: AbortSignal.timeout(8_000),
    });
    if (!result.ok) {
      response.status(502).json({ error: "Threat intelligence provider failed." });
      return;
    }
    const body = (await result.json()) as { data?: Record<string, unknown> };
    await appendAuditBlock({ eventType: "THREAT_INTELLIGENCE_LOOKUP", actorUserId: response.locals.user?.id, eventData: { ip } });
    response.json({ configured: true, provider: "AbuseIPDB", data: body.data ?? null });
  } catch {
    response.status(502).json({ error: "Threat intelligence provider is unavailable." });
  }
});

router.get("/admin/vulnerabilities", async (request, response): Promise<void> => {
  const cveId = typeof request.query.cveId === "string" ? request.query.cveId.trim() : "";
  const keyword = typeof request.query.keyword === "string" ? request.query.keyword.trim() : "";
  if (!cveId && !keyword) {
    response.status(400).json({ error: "Provide a CVE id or keyword." });
    return;
  }
  const params = new URLSearchParams();
  if (cveId) params.set("cveId", cveId);
  if (keyword) params.set("keywordSearch", keyword);
  params.set("resultsPerPage", "20");
  try {
    const result = await fetch(`https://services.nvd.nist.gov/rest/json/cves/2.0?${params.toString()}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!result.ok) {
      response.status(502).json({ error: "NVD vulnerability service failed." });
      return;
    }
    const body = (await result.json()) as Record<string, unknown>;
    response.json(body);
  } catch {
    response.status(502).json({ error: "NVD vulnerability service is unavailable." });
  }
});

router.get("/admin/compliance", async (_request, response): Promise<void> => {
  await ensureControls();
  response.json(await db.select().from(complianceControlsTable).orderBy(complianceControlsTable.controlId));
});

router.patch("/admin/compliance/:controlId", async (request, response): Promise<void> => {
  const parsed = z.object({
    status: z.enum(["PASS", "FAIL", "WARNING", "NOT_CHECKED"]),
    evidenceNotes: z.string().max(2000).default(""),
  }).safeParse(request.body);
  const controlId = Array.isArray(request.params.controlId) ? request.params.controlId[0] : request.params.controlId;
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid control status or notes." });
    return;
  }
  const [updated] = await db.update(complianceControlsTable).set({
    status: parsed.data.status,
    evidenceNotes: parsed.data.evidenceNotes,
    lastChecked: new Date(),
    updatedByUserId: response.locals.user?.id,
  }).where(eq(complianceControlsTable.controlId, controlId)).returning();
  if (!updated) {
    response.status(404).json({ error: "Control not found." });
    return;
  }
  await appendAuditBlock({ eventType: "COMPLIANCE_CONTROL_UPDATED", actorUserId: response.locals.user?.id, eventData: { controlId, status: updated.status } });
  response.json(updated);
});

router.get("/admin/forensics", async (request, response): Promise<void> => {
  const limit = Math.min(200, Math.max(1, Number(request.query.limit) || 100));
  const filters = [];
  const userId = typeof request.query.userId === "string" ? Number(request.query.userId) : NaN;
  const ip = typeof request.query.ip === "string" ? request.query.ip.trim() : "";
  const device = typeof request.query.device === "string" ? request.query.device.trim() : "";
  const riskLevel = typeof request.query.riskLevel === "string" ? request.query.riskLevel.trim().toUpperCase() : "";
  const minRisk = typeof request.query.minRisk === "string" ? Number(request.query.minRisk) : NaN;
  const maxRisk = typeof request.query.maxRisk === "string" ? Number(request.query.maxRisk) : NaN;
  const from = typeof request.query.from === "string" ? new Date(request.query.from) : null;
  const to = typeof request.query.to === "string" ? new Date(request.query.to) : null;
  if (Number.isInteger(userId) && userId > 0) filters.push(eq(riskEvaluationsTable.userId, userId));
  if (ip) filters.push(eq(riskEvaluationsTable.ipAddress, ip));
  if (device) filters.push(ilike(riskEvaluationsTable.deviceIdentifier, `%${device}%`));
  if (riskLevel) filters.push(eq(riskEvaluationsTable.riskLevel, riskLevel as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"));
  if (Number.isFinite(minRisk)) filters.push(gte(riskEvaluationsTable.riskScore, Math.max(0, Math.min(100, minRisk))));
  if (Number.isFinite(maxRisk)) filters.push(lte(riskEvaluationsTable.riskScore, Math.max(0, Math.min(100, maxRisk))));
  if (from && !Number.isNaN(from.getTime())) filters.push(gte(riskEvaluationsTable.createdAt, from));
  if (to && !Number.isNaN(to.getTime())) filters.push(lte(riskEvaluationsTable.createdAt, to));
  const rows = await db.select({
    id: riskEvaluationsTable.id,
    timestamp: riskEvaluationsTable.createdAt,
    userId: riskEvaluationsTable.userId,
    ip: riskEvaluationsTable.ipAddress,
    device: riskEvaluationsTable.deviceIdentifier,
    riskScore: riskEvaluationsTable.riskScore,
    riskLevel: riskEvaluationsTable.riskLevel,
    accessDecision: riskEvaluationsTable.accessDecision,
    riskFactors: riskEvaluationsTable.riskFactors,
  }).from(riskEvaluationsTable).where(filters.length ? and(...filters) : undefined).orderBy(desc(riskEvaluationsTable.createdAt)).limit(limit);
  response.json(rows.map((row) => ({ ...row, eventType: "RISK_EVALUATION", mlResult: null, alertReference: null, incidentReference: null, auditReference: null })));
});

export default router;