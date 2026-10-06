import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import {
  EvidenceModel,
  InvestigationModel,
  ResourceAccessEventModel,
  SecurityAlertModel,
  type User,
} from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";
import { saveEvidenceFile, readEvidenceFile, deleteEvidenceFile } from "../lib/evidence-storage";
import { analyzeEvidenceContent } from "../lib/log-analyzer";
import { recordRiskSecurityEvent } from "../lib/security-events";
import { evaluateResourceAccessRisk, persistRiskEvaluation } from "../lib/risk";
import { generateChatCompletion } from "../lib/ollama-client";
import { TRINETRA_SYSTEM_PROMPT, buildTrinetraUserPrompt, parseTrinetraResponse } from "../lib/trinetra-prompt";
import { generateAndCacheEvidenceExplanation } from "../lib/evidence-explanation";
import { createUnauthorizedEvidenceAccessNotification } from "../lib/notifications";
import { approxLocationString } from "../lib/geo";

const router: IRouter = Router();
router.use(requireAuth);

function fallbackEvidenceExplanation(
  evidenceId: string,
  filename: string,
  analysis: { riskScore: number; riskLevel: string; findings: Array<{ title: string }> },
): string {
  const findingTitles = analysis.findings.map((f) => f.title).join(", ") || "No abnormal findings";
  return `Evidence ${filename} (${evidenceId}) was analyzed with risk score ${analysis.riskScore}/100 (${analysis.riskLevel}). Findings: ${findingTitles}.`;
}

const uploadSchema = z.object({
  originalFilename: z.string().min(1).max(255),
  contentBase64: z.string().min(1),
  mimeType: z.string().default("text/plain"),
  evidenceType: z.enum(["LOG", "REPORT", "INDICATOR", "STATIC_BINARY", "DOCUMENT", "OTHER"]).optional(),
});

router.post("/evidence", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const parsed = uploadSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid upload payload: filename and contentBase64 required." });
    return;
  }

  const { originalFilename, contentBase64, mimeType } = parsed.data;

  let buffer: Buffer;
  try {
    const raw = contentBase64.includes(",") ? contentBase64.split(",")[1] : contentBase64;
    buffer = Buffer.from(raw, "base64");
  } catch {
    response.status(400).json({ error: "Invalid base64 encoded content." });
    return;
  }

  // Size validation: 25MB max
  if (buffer.length > 25 * 1024 * 1024) {
    response.status(413).json({ error: "File exceeds 25MB security vault limit." });
    return;
  }

  try {
    const stored = await saveEvidenceFile(originalFilename, buffer);
    const analysis = analyzeEvidenceContent(originalFilename, buffer, mimeType);

    const evidenceId = `EVD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const ext = originalFilename.split(".").pop()?.toLowerCase() || "";

    let inferredType = parsed.data.evidenceType;
    if (!inferredType) {
      if (["exe", "dll", "bin", "elf", "so", "msi"].includes(ext)) inferredType = "STATIC_BINARY";
      else if (["log", "txt", "out"].includes(ext)) inferredType = "LOG";
      else if (["pdf", "csv", "json", "xml"].includes(ext)) inferredType = "REPORT";
      else inferredType = "OTHER";
    }

    const evidence = await EvidenceModel.create({
      id: evidenceId,
      ownerUserId: user.id,
      ownerEmail: user.email,
      workspaceId: "default-workspace",
      originalFilename,
      safeFilename: stored.safeFilename,
      mimeType,
      fileExtension: ext,
      size: stored.size,
      sha256: stored.sha256,
      storagePath: stored.storageKey,
      evidenceType: inferredType,
      analysisStatus: "ANALYZED",
      riskScore: analysis.riskScore,
      riskLevel: analysis.riskLevel,
      analysisSummary: analysis.summary,
      findings: analysis.findings,
      indicators: analysis.indicators,
      eventTimeline: analysis.eventTimeline,
      // Only admin callers (guided demo) may tag a record as demo data.
      isDemo: user.role === "ADMIN" && request.body?.isDemo === true,
    });

    // Record blockchain audit block for evidence upload
    await appendAuditBlock({
      eventType: "EVIDENCE_UPLOADED",
      actorUserId: user.id,
      createdByUserId: user.id,
      eventData: {
        evidenceId: evidence.id,
        filename: originalFilename,
        sha256: stored.sha256,
        size: stored.size,
        riskScore: analysis.riskScore,
        riskLevel: analysis.riskLevel,
      },
    });

    // Generate the TRINETRA explanation ONCE and cache it on the record so page
    // views never re-run inference (shared with the guided demo path).
    await generateAndCacheEvidenceExplanation(
      { id: evidence.id, originalFilename },
      analysis,
    );

    // If high/critical risk patterns identified, generate automated security alert
    if (analysis.riskScore >= 60) {
      const evaluation = await evaluateResourceAccessRisk(user, request, evidenceId, "EVIDENCE");
      evaluation.riskScore = Math.max(evaluation.riskScore, analysis.riskScore);
      evaluation.riskLevel = analysis.riskLevel;
      evaluation.riskFactors = Array.from(
        new Set([...evaluation.riskFactors, "evidence_risk_indicators", ...analysis.findings.map((f) => f.title)])
      );
      await persistRiskEvaluation(evaluation, response.locals.sessionId ?? null);

      const securityResult = await recordRiskSecurityEvent({
        user,
        request,
        evaluation,
        eventType: "EVIDENCE_HIGH_RISK_DETECTED",
        forceAlert: true,
      });

      // Automatically create an Investigation record
      const invId = `INV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      await InvestigationModel.create({
        id: invId,
        title: `Investigation: ${originalFilename} anomalies`,
        status: "Under Investigation",
        severity: analysis.riskLevel === "CRITICAL" ? "Critical" : "High",
        riskScore: analysis.riskScore,
        evidenceId: evidence.id,
        evidenceFilename: originalFilename,
        leadIndicator: analysis.indicators[0]?.value || "Anomalous traffic cluster",
        summary: analysis.summary,
        findings: analysis.findings.map((f) => ({ title: f.title, detail: f.detail, severity: f.severity })),
        indicators: analysis.indicators.map((i) => ({ type: i.type, value: i.value })),
        timeline: [
          { time: new Date().toISOString(), event: `Evidence uploaded and parsed: ${originalFilename}`, actor: user.email },
          { time: new Date().toISOString(), event: `Security alert triggered (${analysis.riskLevel})`, actor: "Zero Trust Engine" },
        ],
        trinetraAssessment: `Grounded evidence analysis for ${originalFilename} indicates elevated risk (${analysis.riskScore}/100) with ${analysis.findings.length} findings.`,
        recommendedActions: analysis.recommendedActions,
        relatedAlertId: securityResult.alertId,
        relatedIncidentId: securityResult.incidentId,
        assignedTo: "Security Desk",
        createdByUserId: user.id,
      });
    }

    response.status(201).json(evidence);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to store evidence";
    response.status(500).json({ error: msg });
  }
});

router.get("/evidence", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const filter = user.role === "ADMIN" ? {} : { ownerUserId: user.id };
  // Demo-reset items remain in storage but are hidden from the active list.
  const activeFilter = { ...filter, demoRevokedAt: null };

  // Pagination: page/pageSize (pageSize capped at 100) to avoid shipping every
  // item's full findings/timeline payload at once.
  const page = Math.max(1, Number(request.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(request.query.pageSize) || 25));
  const total = await EvidenceModel.countDocuments(activeFilter);
  const rows = await EvidenceModel.find(activeFilter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    // List view does not need the full per-event timeline; detail endpoints still return it.
    .select({ eventTimeline: 0 })
    .lean();

  response.json({
    items: rows,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  });
});

router.get("/evidence/:id", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const evidence = await EvidenceModel.findOne({ id }).lean();

  if (!evidence) {
    response.status(404).json({ error: "Evidence not found." });
    return;
  }

  // Authorization check: User must own the evidence, or be ADMIN
  if (user.role !== "ADMIN" && evidence.ownerUserId !== user.id) {
    const ip = request.ip?.trim() || "unknown-ip";
    const deviceId =
      request.get("x-device-id")?.trim().slice(0, 240) ||
      request.get("user-agent")?.slice(0, 240) ||
      "unknown-device";
    const approxLoc = approxLocationString(ip);

    // Record unauthorized access event
    const accessEvent = await ResourceAccessEventModel.create({
      id: `RAE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      resourceType: "EVIDENCE",
      resourceId: evidence.id,
      resourceOwnerId: evidence.ownerUserId,
      requesterUserId: user.id,
      requesterEmail: user.email,
      action: "VIEW",
      decision: "DENY",
      reason: "Unauthorized attempt to access private evidence item belonging to another operator.",
      ipAddress: ip,
      deviceIdentifier: deviceId,
      riskScore: 75,
    });

    // Feed to Zero Trust
    const evaluation = await evaluateResourceAccessRisk(user, request, evidence.id, "EVIDENCE");
    evaluation.riskScore = Math.max(evaluation.riskScore, 75);
    evaluation.riskFactors.push("unauthorized_evidence_access_denial");
    await persistRiskEvaluation(evaluation, response.locals.sessionId ?? null);

    // If repeated unauthorized attempts, escalate alert
    await recordRiskSecurityEvent({
      user,
      request,
      evaluation,
      eventType: "UNAUTHORIZED_RESOURCE_ACCESS_ATTEMPT",
      forceAlert: true,
    });

    await appendAuditBlock({
      eventType: "UNAUTHORIZED_RESOURCE_ACCESS_ATTEMPT",
      actorUserId: user.id,
      createdByUserId: user.id,
      eventData: {
        resourceId: evidence.id,
        resourceType: "EVIDENCE",
        ownerUserId: evidence.ownerUserId,
        requesterUserId: user.id,
        decision: "DENY",
        accessEventId: accessEvent.id,
      },
    });

    // Notify the evidence owner (best-effort)
    await createUnauthorizedEvidenceAccessNotification({
      ownerUserId: evidence.ownerUserId,
      evidenceId: evidence.id,
      filename: evidence.originalFilename,
      approxLocation: approxLoc,
    });

    response.status(403).json({ error: "Forbidden: You are not authorized to view this security evidence." });
    return;
  }

  response.json(evidence);
});

router.get("/evidence/:id/download", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const evidence = await EvidenceModel.findOne({ id }).lean();

  if (!evidence) {
    response.status(404).json({ error: "Evidence not found." });
    return;
  }

  // Authorization check
  if (user.role !== "ADMIN" && evidence.ownerUserId !== user.id) {
    await ResourceAccessEventModel.create({
      id: `RAE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      resourceType: "EVIDENCE",
      resourceId: evidence.id,
      resourceOwnerId: evidence.ownerUserId,
      requesterUserId: user.id,
      requesterEmail: user.email,
      action: "DOWNLOAD",
      decision: "DENY",
      reason: "Unauthorized attempt to download private evidence.",
      ipAddress: request.ip?.trim() || "unknown-ip",
      deviceIdentifier: request.get("user-agent")?.slice(0, 240) || "unknown-device",
      riskScore: 80,
    });

    await appendAuditBlock({
      eventType: "UNAUTHORIZED_EVIDENCE_DOWNLOAD_DENIED",
      actorUserId: user.id,
      eventData: { evidenceId: evidence.id, decision: "DENY" },
    });

    response.status(403).json({ error: "Forbidden: You are not authorized to download this security evidence." });
    return;
  }

  try {
    const fileBuffer = await readEvidenceFile(evidence.storagePath);
    await appendAuditBlock({
      eventType: "EVIDENCE_DOWNLOADED",
      actorUserId: user.id,
      eventData: { evidenceId: evidence.id, filename: evidence.originalFilename },
    });

    response.setHeader("Content-Type", evidence.mimeType || "application/octet-stream");
    response.setHeader("Content-Disposition", `attachment; filename="${evidence.safeFilename}"`);
    response.send(fileBuffer);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to retrieve evidence file";
    response.status(500).json({ error: msg });
  }
});

router.delete("/evidence/:id", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const evidence = await EvidenceModel.findOne({ id }).lean();

  if (!evidence) {
    response.status(404).json({ error: "Evidence not found." });
    return;
  }

  if (user.role !== "ADMIN" && evidence.ownerUserId !== user.id) {
    response.status(403).json({ error: "Forbidden: You cannot delete this evidence." });
    return;
  }

  try {
    await deleteEvidenceFile(evidence.storagePath);
    await EvidenceModel.deleteOne({ id });

    await appendAuditBlock({
      eventType: "EVIDENCE_DELETED",
      actorUserId: user.id,
      eventData: { evidenceId: id, filename: evidence.originalFilename },
    });

    response.status(204).end();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to delete evidence";
    response.status(500).json({ error: msg });
  }
});

router.post("/evidence/:id/create-investigation", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const evidence = await EvidenceModel.findOne({ id }).lean();

  if (!evidence) {
    response.status(404).json({ error: "Evidence not found." });
    return;
  }

  if (user.role !== "ADMIN" && evidence.ownerUserId !== user.id) {
    response.status(403).json({ error: "Forbidden: You are not authorized to open investigations from this evidence." });
    return;
  }

  // Pure linking: pre-fill from the evidence's already-stored analysis. No new
  // analysis is performed here.
  const invId = `INV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const now = new Date().toISOString();
  const investigation = await InvestigationModel.create({
    id: invId,
    title: `Investigation: ${evidence.originalFilename} findings`,
    status: "Open",
    severity: evidence.riskLevel === "CRITICAL" ? "Critical" : evidence.riskLevel === "HIGH" ? "High" : evidence.riskLevel === "MEDIUM" ? "Medium" : "Low",
    riskScore: evidence.riskScore,
    evidenceId: evidence.id,
    evidenceFilename: evidence.originalFilename,
    leadIndicator: evidence.indicators[0]?.value || "Pending triage",
    summary: evidence.analysisSummary || `Investigation opened from evidence ${evidence.id}.`,
    findings: evidence.findings.map((f) => ({ title: f.title, detail: f.detail, severity: f.severity })),
    indicators: evidence.indicators.map((i) => ({ type: i.type, value: i.value })),
    timeline: [
      { time: now, event: `Investigation opened from evidence ${evidence.id} (${evidence.originalFilename})`, actor: user.email },
    ],
    trinetraAssessment: (evidence as { aiExplanationCache?: { whyThisMatters: string } | null }).aiExplanationCache?.whyThisMatters || `Evidence ${evidence.id} stored with risk score ${evidence.riskScore}/100.`,
    recommendedActions: [
      "Review attached evidence and indicators.",
      "Check threat intelligence for lead indicators.",
      "Contain source entities if anomalous behavior is confirmed.",
    ],
    relatedAlertId: null,
    relatedIncidentId: null,
    assignedTo: "Security Desk",
    createdByUserId: user.id,
    isDemo: user.role === "ADMIN" && request.body?.isDemo === true,
  });

  await appendAuditBlock({
    eventType: "INVESTIGATION_CREATED_FROM_EVIDENCE",
    actorUserId: user.id,
    createdByUserId: user.id,
    eventData: { investigationId: invId, evidenceId: evidence.id, filename: evidence.originalFilename },
  });

  response.status(201).json(investigation);
});

router.post("/evidence/:id/explain", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const evidence = await EvidenceModel.findOne({ id }).lean();

  if (!evidence) {
    response.status(404).json({ error: "Evidence not found." });
    return;
  }

  if (user.role !== "ADMIN" && evidence.ownerUserId !== user.id) {
    response.status(403).json({ error: "Forbidden." });
    return;
  }

  const fallbackText = `Evidence ${evidence.originalFilename} presents risk score ${evidence.riskScore}/100 (${evidence.riskLevel}). Findings: ${evidence.findings.map((f: { title: string }) => f.title).join(", ") || "No abnormal findings"}.`;
  const fallbackRecommendation = evidence.riskScore >= 60
    ? "Contain source indicators, escalate to an investigation, and preserve forensic artifacts."
    : "Maintain monitoring and review access controls.";

  try {
    const prompt = buildTrinetraUserPrompt(
      {
        evidenceId: evidence.id,
        filename: evidence.originalFilename,
        riskScore: evidence.riskScore,
        riskLevel: evidence.riskLevel,
        findings: evidence.findings,
        indicators: evidence.indicators,
        summary: evidence.analysisSummary,
      },
      "Please provide a security analyst explanation of this evidence and recommend containment or next actions."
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
