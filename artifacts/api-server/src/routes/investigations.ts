import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import {
  InvestigationModel,
  EvidenceModel,
  SecurityAlertModel,
  SecurityIncidentModel,
  type Investigation,
  type User,
} from "@workspace/db";
import { requireAuth, requireAdmin } from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";
import { blockIp, blockUser } from "../lib/security-events";
import { generateChatCompletion } from "../lib/ollama-client";
import { TRINETRA_SYSTEM_PROMPT, buildTrinetraUserPrompt, parseTrinetraResponse } from "../lib/trinetra-prompt";

const router: IRouter = Router();
router.use(requireAuth);

const createInvestigationSchema = z.object({
  title: z.string().min(3).max(255),
  evidenceId: z.string().optional(),
  relatedAlertId: z.string().optional(),
  relatedIncidentId: z.string().optional(),
  leadIndicator: z.string().optional(),
  summary: z.string().optional(),
  severity: z.enum(["Critical", "High", "Medium", "Low"]).default("Medium"),
  riskScore: z.number().min(0).max(100).default(50),
});

const ADMIN_ONLY_STATUSES = ["Contained", "Closed"] as const;

function canAccessInvestigation(
  user: User,
  investigation: Pick<Investigation, "createdByUserId">,
): boolean {
  return user.role === "ADMIN" || investigation.createdByUserId === user.id;
}

function canModifyInvestigation(
  user: User,
  investigation: Pick<Investigation, "createdByUserId">,
): boolean {
  // Containment and closure are administrative decisions; the creating analyst
  // may move a case through early triage states only.
  return user.role === "ADMIN";
}

router.get("/investigations", async (_request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  // Investigations embed linked evidence metadata (filenames, findings, IOCs).
  // Visibility matches the evidence vault rule: owner sees own cases, admin sees all.
  const filter = user.role === "ADMIN" ? {} : { createdByUserId: user.id };
  const rows = await InvestigationModel.find(filter).sort({ createdAt: -1 }).lean();
  response.json(rows);
});

router.post("/investigations", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const parsed = createInvestigationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid investigation details." });
    return;
  }

  const { title, evidenceId, relatedAlertId, relatedIncidentId, leadIndicator, summary, severity, riskScore } =
    parsed.data;

  let evidenceFilename: string | null = null;
  let findings: Array<{ title: string; detail: string; severity: string }> = [];
  let indicators: Array<{ type: string; value: string }> = [];

  if (evidenceId) {
    const evidence = await EvidenceModel.findOne({ id: evidenceId }).lean();
    if (evidence) {
      evidenceFilename = evidence.originalFilename;
      findings = evidence.findings.map((f: { title: string; detail: string; severity: string }) => ({ title: f.title, detail: f.detail, severity: f.severity }));
      indicators = evidence.indicators.map((i: { type: string; value: string }) => ({ type: i.type, value: i.value }));
    }
  }

  const id = `INV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const now = new Date().toISOString();

  const investigation = await InvestigationModel.create({
    id,
    title,
    status: "Open",
    severity,
    riskScore,
    evidenceId: evidenceId || null,
    evidenceFilename,
    leadIndicator: leadIndicator || (indicators[0]?.value ?? "Pending triage"),
    summary: summary || `Investigation opened for ${evidenceFilename || title}.`,
    findings,
    indicators,
    timeline: [
      { time: now, event: `Investigation opened: ${title}`, actor: user.email },
    ],
    trinetraAssessment: `Investigation ${id} initiated with severity ${severity} and baseline risk score ${riskScore}/100.`,
    recommendedActions: [
      "Review attached evidence and indicators.",
      "Check threat intelligence for lead indicators.",
      "Contain source entities if anomalous behavior is confirmed.",
    ],
    relatedAlertId: relatedAlertId || null,
    relatedIncidentId: relatedIncidentId || null,
    assignedTo: "Security Desk",
    createdByUserId: user.id,
  });

  await appendAuditBlock({
    eventType: "INVESTIGATION_CREATED",
    actorUserId: user.id,
    createdByUserId: user.id,
    eventData: { investigationId: id, title, severity, riskScore },
  });

  response.status(201).json(investigation);
});

router.get("/investigations/:id", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const investigation = await InvestigationModel.findOne({ id }).lean();
  if (!investigation) {
    response.status(404).json({ error: "Investigation not found." });
    return;
  }
  if (!canAccessInvestigation(user, investigation)) {
    response.status(403).json({ error: "Forbidden: This investigation belongs to another operator." });
    return;
  }
  response.json(investigation);
});

router.patch("/investigations/:id/status", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const schema = z.object({
    status: z.enum(["Open", "Under Investigation", "Contained", "Closed"]),
    note: z.string().optional(),
  });

  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid status value." });
    return;
  }

  const investigation = await InvestigationModel.findOne({ id });
  if (!investigation) {
    response.status(404).json({ error: "Investigation not found." });
    return;
  }
  if (!canAccessInvestigation(user, investigation)) {
    response.status(403).json({ error: "Forbidden: This investigation belongs to another operator." });
    return;
  }
  if ((ADMIN_ONLY_STATUSES as readonly string[]).includes(parsed.data.status) && !canModifyInvestigation(user, investigation)) {
    response.status(403).json({ error: "Administrator access required to contain or close an investigation." });
    return;
  }

  investigation.status = parsed.data.status;
  investigation.timeline.push({
    time: new Date().toISOString(),
    event: `Status changed to ${parsed.data.status}${parsed.data.note ? `: ${parsed.data.note}` : ""}`,
    actor: user.email,
  });

  await investigation.save();

  await appendAuditBlock({
    eventType: "INVESTIGATION_STATUS_UPDATED",
    actorUserId: user.id,
    eventData: { investigationId: id, newStatus: parsed.data.status },
  });

  response.json(investigation);
});

router.post("/investigations/:id/contain", requireAdmin, async (request: Request, response: Response): Promise<void> => {
  const admin = response.locals.user as User;
  const id = request.params.id;
  const schema = z.object({
    ipAddress: z.string().optional(),
    userId: z.number().optional(),
    reason: z.string().min(3).default("Investigation containment response"),
    isDemo: z.boolean().optional(),
  });

  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid containment parameters." });
    return;
  }

  const investigation = await InvestigationModel.findOne({ id });
  if (!investigation) {
    response.status(404).json({ error: "Investigation not found." });
    return;
  }

  const actionsTaken: string[] = [];
  let targetIp = parsed.data.ipAddress;
  if (!targetIp && investigation.leadIndicator && isIP(investigation.leadIndicator)) {
    targetIp = investigation.leadIndicator;
  }

  if (targetIp) {
    await blockIp({ ipAddress: targetIp, adminUserId: admin.id, reason: parsed.data.reason });
    actionsTaken.push(`Contained IP address ${targetIp}`);
  }

  if (parsed.data.userId) {
    await blockUser({ userId: parsed.data.userId, adminUserId: admin.id, reason: parsed.data.reason });
    actionsTaken.push(`Contained user account #${parsed.data.userId}`);
  }

  if (actionsTaken.length === 0) {
    response.status(400).json({ error: "Specify an ipAddress or userId to contain." });
    return;
  }

  investigation.status = "Contained";
  const now = new Date().toISOString();
  for (const action of actionsTaken) {
    investigation.timeline.push({ time: now, event: action, actor: admin.email });
  }
  await investigation.save();

  await appendAuditBlock({
    eventType: "INVESTIGATION_CONTAINMENT_EXECUTED",
    actorUserId: admin.id,
    eventData: { investigationId: id, actions: actionsTaken, blockedIp: targetIp },
  });

  response.json({ message: "Containment executed.", actionsTaken, blockedIp: targetIp, investigation });
});

router.post("/investigations/:id/explain", async (request: Request, response: Response): Promise<void> => {
  const id = request.params.id;
  const investigation = await InvestigationModel.findOne({ id }).lean();
  if (!investigation) {
    response.status(404).json({ error: "Investigation not found." });
    return;
  }

  const fallbackText = `Investigation ${investigation.id} (${investigation.title}) is currently ${investigation.status} with risk score ${investigation.riskScore}/100. Key indicators: ${investigation.indicators.map((i: { type: string; value: string }) => `${i.type}:${i.value}`).join(", ") || "none"}.`;
  const fallbackRecommendation = investigation.status !== "Contained"
    ? "Review high-frequency indicators, verify threat reputation, and execute automated containment if source is untrusted."
    : "Evidence is contained. Review forensic timeline and proceed with remediation.";

  try {
    const prompt = buildTrinetraUserPrompt(
      {
        investigationId: investigation.id,
        title: investigation.title,
        status: investigation.status,
        severity: investigation.severity,
        riskScore: investigation.riskScore,
        leadIndicator: investigation.leadIndicator,
        findings: investigation.findings,
        indicators: investigation.indicators,
        timeline: investigation.timeline,
      },
      "Explain the current state of this investigation and what actions the operator should take next."
    );

    const aiRes = await generateChatCompletion([
      { role: "system", content: TRINETRA_SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ]);

    if (aiRes.text) {
      const parsed = parseTrinetraResponse(aiRes.text, fallbackRecommendation);
      response.json({
        assistant: "TRINETRA AI",
        responseSource: "local-ai",
        mode: "LOCAL AI",
        whyThisMatters: parsed.whyThisMatters,
        recommendedAction: parsed.recommendedAction,
        latencyMs: aiRes.latencyMs,
      });
      return;
    }
  } catch {
    // Fall back cleanly
  }

  response.json({
    assistant: "TRINETRA AI",
    responseSource: "rule-based-fallback",
    mode: "RULE-BASED FALLBACK",
    whyThisMatters: fallbackText,
    recommendedAction: fallbackRecommendation,
  });
});

export default router;
