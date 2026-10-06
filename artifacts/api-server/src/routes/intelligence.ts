import { isIP } from "node:net";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { ComplianceControlModel, RiskEvaluationModel, SessionModel } from "@workspace/db";
import { requireAuth, requireAdmin } from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";
import { checkOllamaHealth, generateChatCompletion, getOllamaModel } from "../lib/ollama-client";
import { TRINETRA_SYSTEM_PROMPT, buildTrinetraUserPrompt, parseTrinetraResponse } from "../lib/trinetra-prompt";
import { approxLocationString } from "../lib/geo";
import type { Request, Response } from "express";

const router: IRouter = Router();

// Public / Authenticated status check for TRINETRA AI
router.get("/trinetra/status", async (_request, response): Promise<void> => {
  const model = getOllamaModel();
  const health = await checkOllamaHealth(2000);
  response.json({
    assistant: "TRINETRA AI",
    product: "SentrixAI Security Intelligence",
    reachable: health.reachable,
    model,
    installedModels: health.models,
    status: health.reachable ? "ONLINE" : "OFFLINE",
    mode: health.reachable ? "LOCAL_AI" : "RULE-BASED FALLBACK",
  });
});

router.use("/admin", requireAdmin);

// Authenticated TRINETRA analysis for user's own security events
router.post("/trinetra/analyze", requireAuth, async (request: Request, response: Response): Promise<void> => {
  const parsed = z.object({
    event: z.string().max(120).optional(),
    message: z.string().max(500).optional(),
    severity: z.string().max(40).optional(),
    relatedEntityType: z.string().max(40).nullable().optional(),
    relatedEntityId: z.string().max(120).nullable().optional(),
  }).safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid security context." });
    return;
  }

  const input = parsed.data;
  const userId = response.locals.user?.id as number;
  let securityContext: {
    alertType?: string;
    severity?: string;
    riskScore: number;
    riskLevel: string | null;
    accessDecision: string | null;
    riskFactors: string[];
    deviceIdentifier: string | null;
    ipAddress: string | null;
    approxLocation: string | null;
    timestamp: string | null;
    sessionId: number | null;
  } = {
    alertType: input.event,
    severity: input.severity,
    riskScore: 0,
    riskLevel: null,
    accessDecision: null,
    riskFactors: [],
    deviceIdentifier: null,
    ipAddress: null,
    approxLocation: null,
    timestamp: null,
    sessionId: null,
  };

  // Notifications link login alerts to the real session created by that login.
  // Resolve that link on the server so the browser cannot fabricate telemetry.
  // The login-time evaluation is the EARLIEST one recorded for that session —
  // later resource-access evaluations of the same session are separate events.
  if (input.relatedEntityType === "SESSION" && input.relatedEntityId) {
    const sessionId = Number(input.relatedEntityId);
    if (Number.isInteger(sessionId)) {
      const session = await SessionModel.findOne({ id: sessionId, userId }).lean();
      const evaluation = await RiskEvaluationModel.findOne({ userId, sessionId }).sort({ createdAt: 1 }).lean();
      if (session) {
        securityContext.sessionId = session.id;
        securityContext.deviceIdentifier = session.deviceIdentifier ?? null;
        securityContext.ipAddress = session.ipAddress ?? null;
        securityContext.timestamp = session.createdAt?.toISOString() ?? null;
      }
      if (evaluation) {
        securityContext.riskScore = evaluation.riskScore;
        securityContext.riskLevel = evaluation.riskLevel;
        securityContext.accessDecision = evaluation.accessDecision;
        securityContext.riskFactors = evaluation.riskFactors ?? [];
        securityContext.deviceIdentifier = evaluation.deviceIdentifier;
        securityContext.ipAddress = evaluation.ipAddress;
        securityContext.timestamp = evaluation.createdAt?.toISOString() ?? securityContext.timestamp;
      }
      const resolvedIp = securityContext.ipAddress;
      if (resolvedIp) securityContext.approxLocation = approxLocationString(resolvedIp);
    }
  }

  const fallbackExplanation = `Security event ${securityContext.alertType || "Unknown"} was recorded with risk ${securityContext.riskScore}/100 (${securityContext.riskLevel || "UNKNOWN"}). Device: ${securityContext.deviceIdentifier || "unknown"}; IP: ${securityContext.ipAddress || "unknown"}. Factors: ${securityContext.riskFactors.join(", ") || "none recorded"}.`;
  const fallbackRecommendation = securityContext.riskScore >= 60
    ? "Review the session and risk factors, then revoke the session if this sign-in was not authorized."
    : "Verify that the device and network context are expected and continue monitoring.";

  const health = await checkOllamaHealth(2000);
  if (health.reachable) {
    try {
      const userPrompt = buildTrinetraUserPrompt(securityContext, `Analyze this security event: ${input.message || "No additional notification text."}`);
      const chatRes = await generateChatCompletion(
        [{ role: "system", content: TRINETRA_SYSTEM_PROMPT }, { role: "user", content: userPrompt }],
        { timeoutMs: 120000 }
      );
      const parsedRes = parseTrinetraResponse(chatRes.text, fallbackRecommendation);
      response.json({
        explanation: parsedRes.whyThisMatters,
        recommendation: parsedRes.recommendedAction,
        mode: "LOCAL_AI" as const,
        model: chatRes.model,
        context: securityContext,
      });
      return;
    } catch {
      // Ollama failure is reported honestly through the deterministic fallback below.
    }
  }

  response.json({
    explanation: fallbackExplanation,
    recommendation: fallbackRecommendation,
    mode: "RULE-BASED FALLBACK" as const,
    model: null,
    fallbackReason: "Ollama unavailable",
    context: securityContext,
  });
});

const defaultControls = [
  ["AUTH-01", "Authentication", "Password policy", "Passwords have minimum length and are hashed server-side."],
  ["AUTH-02", "Authentication", "Session cookies", "Sessions use opaque, httpOnly cookies with expiry."],
  ["ACC-01", "Access Control", "Server authorization", "Administrative operations are checked on the server."],
  ["LOG-01", "Logging", "Security audit trail", "Meaningful security actions are recorded in the tamper-evident chain."],
  ["INC-01", "Incident Response", "Alert and incident workflow", "High-risk events can create alerts and incidents for review."],
  ["MON-01", "Monitoring", "Risk monitoring", "Zero Trust risk evaluations are retained for investigation."],
] as const;

async function ensureControls() {
  const existing = await ComplianceControlModel.findOne().limit(1).lean();
  if (existing) return;
  await ComplianceControlModel.create(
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
  const fallbackExplanation = score >= 80
    ? `This is a critical event because the Zero Trust score is ${score}/100. The recorded factors are ${factors}.`
    : score >= 60
      ? `This event needs administrator review because the Zero Trust score is ${score}/100 and the recorded factors are ${factors}.`
      : `The current event has a Zero Trust score of ${score}/100. The recorded context is ${factors}.`;
  const fallbackRecommendation = score >= 60
    ? "Contain the source IP, review the session timeline, and preserve evidence before remediation."
    : "Continue monitoring and verify that the device and network context remain expected.";

  // Attempt real local Ollama inference
  const health = await checkOllamaHealth(2000);
  if (health.reachable) {
    try {
      const userPrompt = buildTrinetraUserPrompt(
        {
          alertType: context.alertType,
          severity: context.severity,
          riskScore: score,
          riskLevel: context.riskLevel,
          riskFactors: context.riskFactors,
          mlPrediction: context.mlPrediction,
          incidentStatus: context.incidentStatus,
        },
        context.question
      );
      const chatRes = await generateChatCompletion(
        [
          { role: "system", content: TRINETRA_SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        { timeoutMs: 120000 }
      );

      const parsedRes = parseTrinetraResponse(chatRes.text, fallbackRecommendation);

      response.json({
        assistant: "TRINETRA AI",
        product: "SentrixAI Security Intelligence",
        mode: "LOCAL_AI",
        serviceStatus: "ONLINE",
        model: chatRes.model,
        latencyMs: chatRes.latencyMs,
        whyThisMatters: parsedRes.whyThisMatters,
        riskFactors: context.riskFactors ?? [],
        recommendedAction: parsedRes.recommendedAction,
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
      return;
    } catch {
      // Graceful fallback to deterministic engine
    }
  }

  // Deterministic rule-based fallback if Ollama is unreachable, times out, or model error
  response.json({
    assistant: "TRINETRA AI",
    product: "SentrixAI Security Intelligence",
    mode: "RULE-BASED FALLBACK",
    serviceStatus: "OFFLINE",
    model: getOllamaModel(),
    whyThisMatters: fallbackExplanation,
    riskFactors: context.riskFactors ?? [],
    recommendedAction: fallbackRecommendation,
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
  response.json(await ComplianceControlModel.find().sort({ controlId: 1 }).lean());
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
  const updated = await ComplianceControlModel.findOneAndUpdate(
    { controlId },
    {
      status: parsed.data.status,
      evidenceNotes: parsed.data.evidenceNotes,
      lastChecked: new Date(),
      updatedByUserId: response.locals.user?.id,
    },
    { new: true }
  ).lean();
  if (!updated) {
    response.status(404).json({ error: "Control not found." });
    return;
  }
  await appendAuditBlock({ eventType: "COMPLIANCE_CONTROL_UPDATED", actorUserId: response.locals.user?.id, eventData: { controlId, status: updated.status } });
  response.json(updated);
});

router.get("/admin/forensics", async (request, response): Promise<void> => {
  const limit = Math.min(200, Math.max(1, Number(request.query.limit) || 100));
  const query: Record<string, unknown> = {};
  const userId = typeof request.query.userId === "string" ? Number(request.query.userId) : NaN;
  const ip = typeof request.query.ip === "string" ? request.query.ip.trim() : "";
  const device = typeof request.query.device === "string" ? request.query.device.trim() : "";
  const riskLevel = typeof request.query.riskLevel === "string" ? request.query.riskLevel.trim().toUpperCase() : "";
  const minRisk = typeof request.query.minRisk === "string" ? Number(request.query.minRisk) : NaN;
  const maxRisk = typeof request.query.maxRisk === "string" ? Number(request.query.maxRisk) : NaN;
  const from = typeof request.query.from === "string" ? new Date(request.query.from) : null;
  const to = typeof request.query.to === "string" ? new Date(request.query.to) : null;
  if (Number.isInteger(userId) && userId > 0) query.userId = userId;
  if (ip) query.ipAddress = ip;
  if (device) query.deviceIdentifier = { $regex: device, $options: "i" };
  if (riskLevel) query.riskLevel = riskLevel as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  if (Number.isFinite(minRisk)) {
    query.riskScore = { $gte: Math.max(0, Math.min(100, minRisk)) };
  }
  if (Number.isFinite(maxRisk)) {
    const currentRiskScore = query.riskScore as { $gte?: number } | undefined;
    query.riskScore = { ...currentRiskScore, $lte: Math.max(0, Math.min(100, maxRisk)) };
  }
  if (from && !Number.isNaN(from.getTime())) {
    query.createdAt = { $gte: from };
  }
  if (to && !Number.isNaN(to.getTime())) {
    const currentCreatedAt = query.createdAt as { $gte?: Date } | undefined;
    query.createdAt = { ...currentCreatedAt, $lte: to };
  }
  const rows = await RiskEvaluationModel.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  response.json(rows.map((row) => ({
    id: row.id,
    timestamp: row.createdAt,
    userId: row.userId,
    ip: row.ipAddress,
    device: row.deviceIdentifier,
    riskScore: row.riskScore,
    riskLevel: row.riskLevel,
    accessDecision: row.accessDecision,
    riskFactors: row.riskFactors,
    eventType: "RISK_EVALUATION",
    mlResult: null,
    alertReference: null,
    incidentReference: null,
    auditReference: null,
  })));
});

export default router;