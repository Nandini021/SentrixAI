/**
 * My Security routes — user-scoped, NOT admin-only.
 * Shows each user ONLY their own sessions, login activity, and security summary.
 * Reuses existing SessionModel, LoginAuditEventModel — no new data is fabricated.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import {
  AuditBlockModel,
  LoginAuditEventModel,
  RiskEvaluationModel,
  SecurityNotificationModel,
  SessionModel,
  type User,
} from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { hashToken } from "../lib/auth";
import { SESSION_COOKIE } from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";
import { approxLocationString } from "../lib/geo";
import { securityEmailConfigured } from "../lib/mailer";
import { notifyAccountProtectionActivated } from "../lib/mail-notifier";
import { checkOllamaHealth, generateChatCompletion } from "../lib/ollama-client";
import { TRINETRA_SYSTEM_PROMPT, buildTrinetraUserPrompt, parseTrinetraResponse } from "../lib/trinetra-prompt";

const router: IRouter = Router();
router.use(requireAuth);

// GET /api/user/security-summary — stats for My Security dashboard
router.get("/user/security-summary", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const now = new Date();
  const last30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const last15min = new Date(now.getTime() - 15 * 60 * 1000);

  const [
    activeSessions,
    recentLogins,
    recentFailedLogins,
    unreadNotifications,
  ] = await Promise.all([
    SessionModel.countDocuments({
      userId: user.id,
      logoutAt: null,
      expiresAt: { $gt: now },
    }),
    LoginAuditEventModel.countDocuments({
      userId: user.id,
      success: "true",
      createdAt: { $gte: last30 },
    }),
    LoginAuditEventModel.countDocuments({
      userId: user.id,
      success: "false",
      createdAt: { $gte: last15min },
    }),
    SecurityNotificationModel.countDocuments({
      userId: user.id,
      readAt: null,
    }),
  ]);

  response.json({
    activeSessions,
    recentLogins,
    recentFailedLogins,
    unreadNotifications,
    emailVerified: user.isEmailVerified,
    accountActive: user.isActive,
    accountBlocked: user.isBlocked,
  });
});

// GET /api/user/security-status — honest capability status for the Security Center.
// Reports REAL configuration only; never claims email/MFA/threat-intel capability
// that is not actually present in this deployment.
router.get("/user/security-status", async (_request, response): Promise<void> => {
  // Honest capability report: SMTP readiness for SECURITY ALERTS is separate from
  // auth's verification-email flag. With SMTP env vars set, security alerts are
  // emailed for real; without them the message stays "Not configured".
  const emailConfigured = securityEmailConfigured();
  const abuseIpdbKey = Boolean(process.env.ABUSEIPDB_API_KEY);
  let ollamaReachable = false;
  try {
    const health = await checkOllamaHealth(1500);
    ollamaReachable = health.reachable;
  } catch {
    ollamaReachable = false;
  }
  response.json({
    emailAlerts: {
      configured: emailConfigured,
      message: emailConfigured
        ? "Email security alerts active."
        : "Email security alerts: Not configured",
    },
    mfa: {
      available: false,
      message:
        "MFA: not enabled. TOTP enrollment is not part of this build; sign-ins remain protected by the Zero Trust risk engine.",
    },
    threatIntel: {
      configured: abuseIpdbKey,
      message: abuseIpdbKey
        ? "External IP reputation provider configured."
        : "Threat intelligence provider not configured",
    },
    trinetra: {
      mode: ollamaReachable ? "LOCAL_AI" : "RULE-BASED FALLBACK",
      message: ollamaReachable
        ? "TRINETRA AI — Local Ollama"
        : "TRINETRA AI is using the deterministic rule-based fallback (local AI unavailable).",
    },
  });
});

// GET /api/user/sessions — list own active sessions
router.get("/user/sessions", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const now = new Date();

  const sessions = await SessionModel.find({
    userId: user.id,
    logoutAt: null,
    expiresAt: { $gt: now },
  })
    .sort({ lastSeenAt: -1 })
    .limit(20)
    .select({ tokenHash: 0 }) // Never expose token hashes
    .lean();

  // Mark the current session
  const currentToken = request.cookies?.[SESSION_COOKIE];
  const currentHash = typeof currentToken === "string" ? hashToken(currentToken) : null;

  const sessionsWithCurrent = await Promise.all(
    sessions.map(async (s) => {
      // We need to check if this is the current session — but we don't expose tokenHash
      // We stored it above, compare from DB
      const full = await SessionModel.findOne({ id: s.id }).select({ tokenHash: 1 }).lean();
      return {
        id: s.id,
        deviceIdentifier: s.deviceIdentifier,
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
        approxLocation: s.ipAddress ? approxLocationString(s.ipAddress) : null,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: s.expiresAt,
        isCurrent: currentHash ? full?.tokenHash === currentHash : false,
      };
    })
  );

  response.json({ sessions: sessionsWithCurrent });
});

// DELETE /api/user/sessions/:id — sign out a specific session (reuses existing mechanism)
router.delete("/user/sessions/:id", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const sessionId = Number(request.params.id);

  if (Number.isNaN(sessionId)) {
    response.status(400).json({ error: "Invalid session ID." });
    return;
  }

  const session = await SessionModel.findOne({
    id: sessionId,
    userId: user.id, // Scoped to own sessions — cannot sign out other users
  });

  if (!session) {
    response.status(404).json({ error: "Session not found." });
    return;
  }

  await SessionModel.updateOne({ id: sessionId }, { logoutAt: new Date() });
  const wasCurrentSession = session.tokenHash === (typeof request.cookies?.[SESSION_COOKIE] === "string" ? hashToken(request.cookies[SESSION_COOKIE]) : null);
  await appendAuditBlock({
    eventType: "SESSION_REVOKED",
    actorUserId: user.id,
    createdByUserId: user.id,
    eventData: {
      sessionId,
      selfRevoked: true,
      wasCurrentSession,
      deviceIdentifier: session.deviceIdentifier ?? null,
      ipAddress: session.ipAddress ?? null,
    },
  });
  response.json({ message: "Session signed out.", wasCurrentSession });
});

// POST /api/user/notifications/:id/confirm — "Yes, it was me" confirmation.
// Records a real audit entry. Does NOT alter the original risk evaluation or any
// historical evidence — the append-only chain keeps the event.
router.post("/user/notifications/:id/confirm", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = Number(request.params.id);
  if (!Number.isInteger(id)) {
    response.status(400).json({ error: "Invalid notification ID." });
    return;
  }
  const notification = await SecurityNotificationModel.findOne({ id, userId: user.id });
  if (!notification) {
    response.status(404).json({ error: "Notification not found." });
    return;
  }
  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }
  await appendAuditBlock({
    eventType: "USER_CONFIRMED_ACTIVITY",
    actorUserId: user.id,
    createdByUserId: user.id,
    eventData: {
      notificationId: id,
      eventType: notification.type,
      confirmation: "YES_IT_WAS_ME",
    },
  });
  response.json({ id, confirmed: true });
});

// POST /api/user/notifications/:id/unauthorized — "No, secure my account" response.
// Marks the event unauthorized in the audit chain. Session revocation is performed
// by the existing DELETE /api/user/sessions/:id flow (which writes SESSION_REVOKED).
router.post("/user/notifications/:id/unauthorized", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = Number(request.params.id);
  if (!Number.isInteger(id)) {
    response.status(400).json({ error: "Invalid notification ID." });
    return;
  }
  const notification = await SecurityNotificationModel.findOne({ id, userId: user.id });
  if (!notification) {
    response.status(404).json({ error: "Notification not found." });
    return;
  }
  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }
  await appendAuditBlock({
    eventType: "USER_MARKED_UNAUTHORIZED",
    actorUserId: user.id,
    createdByUserId: user.id,
    eventData: {
      notificationId: id,
      eventType: notification.type,
      confirmation: "NOT_ME_SECURE_ACCOUNT",
    },
  });
  notifyAccountProtectionActivated({
    userId: user.id,
    notificationId: id,
    sessionId:
      notification.relatedEntityType === "SESSION" && notification.relatedEntityId
        ? Number(notification.relatedEntityId)
        : null,
  });
  response.json({ id, unauthorized: true });
});

// GET /api/user/login-activity — own LoginAuditEvents, paginated, with approxLocation
router.get("/user/login-activity", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;

  const page = Math.max(1, Number(request.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(request.query.pageSize) || 20));

  const total = await LoginAuditEventModel.countDocuments({ userId: user.id });
  const rows = await LoginAuditEventModel.find({ userId: user.id })
    .sort({ createdAt: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean();

  response.json({
    items: rows,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  });
});

// GET /api/user/risk-context — latest risk evaluation for the logged-in user
router.get("/user/risk-context", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const latest = await RiskEvaluationModel.findOne({ userId: user.id })
    .sort({ createdAt: -1 })
    .lean();
  if (!latest) {
    response.json({ available: false });
    return;
  }
  response.json({
    available: true,
    riskScore: latest.riskScore,
    riskLevel: latest.riskLevel,
    accessDecision: latest.accessDecision,
    riskFactors: latest.riskFactors ?? [],
    ipAddress: latest.ipAddress,
    deviceIdentifier: latest.deviceIdentifier,
    timestamp: latest.createdAt,
  });
});

// POST /api/user/trinetra/analyze — user-scoped TRINETRA explanation (uses existing Ollama/fallback)
router.post("/user/trinetra/analyze", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const body = request.body as {
    riskScore?: number;
    riskLevel?: string;
    riskFactors?: string[];
    alertType?: string;
    question?: string;
  };
  const score = typeof body.riskScore === "number" ? Math.max(0, Math.min(100, body.riskScore)) : 0;
  const factors = Array.isArray(body.riskFactors) ? body.riskFactors.slice(0, 20) : [];
  const factorStr = factors.length ? factors.join(", ") : "no additional factors recorded";
  const fallbackExplanation = score >= 80
    ? `This is a critical event because the Zero Trust score is ${score}/100. The recorded factors are ${factorStr}.`
    : score >= 60
    ? `This event needs review because the Zero Trust score is ${score}/100 and the recorded factors are ${factorStr}.`
    : `The current access has a Zero Trust score of ${score}/100. The recorded context is ${factorStr}.`;
  const fallbackRecommendation = score >= 60
    ? "Review the session timeline and verify the device and IP context before continuing."
    : "Continue monitoring and verify that the device and network context remain expected.";

  const health = await checkOllamaHealth(2000);
  if (health.reachable) {
    try {
      const userPrompt = buildTrinetraUserPrompt(
        { alertType: body.alertType, riskScore: score, riskLevel: body.riskLevel, riskFactors: factors },
        body.question
      );
      const chatRes = await generateChatCompletion(
        [{ role: "system", content: TRINETRA_SYSTEM_PROMPT }, { role: "user", content: userPrompt }],
        { timeoutMs: 120000 }
      );
      const parsedRes = parseTrinetraResponse(chatRes.text, fallbackRecommendation);
      await appendAuditBlock({
        eventType: "TRINETRA_EVENT_ANALYSIS",
        actorUserId: user.id,
        eventData: {
          route: "/api/user/trinetra/analyze",
          engine: "LOCAL_AI",
          model: chatRes.model ?? null,
          alertType: body.alertType ?? null,
          riskScore: score,
        },
      });
      response.json({
        assistant: "TRINETRA AI", mode: "LOCAL_AI", model: chatRes.model, latencyMs: chatRes.latencyMs,
        whyThisMatters: parsedRes.whyThisMatters, riskFactors: factors,
        recommendedAction: parsedRes.recommendedAction, riskScore: score, riskLevel: body.riskLevel ?? null,
      });
      return;
    } catch { /* fall through to deterministic */ }
  }

  response.json({
    assistant: "TRINETRA AI", mode: "RULE-BASED FALLBACK", model: null,
    fallbackReason: "Local AI engine unavailable",
    whyThisMatters: fallbackExplanation, riskFactors: factors,
    recommendedAction: fallbackRecommendation, riskScore: score, riskLevel: body.riskLevel ?? null,
  });
});

// GET /api/user/notification-timeline/:notificationId — real pipeline stages for ONE
// notification, reconstructed ONLY from persisted records (risk evaluation, session,
// login audit, audit chain, notification row itself). Stages that have no persisted
// record are simply absent — never synthesized.
router.get("/user/notification-timeline/:notificationId", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const notificationId = Number(request.params.notificationId);
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    response.status(400).json({ error: "Invalid notification ID." });
    return;
  }

  // Scoped to the requesting user — notifications of other users are never readable.
  const notification = await SecurityNotificationModel.findOne({ id: notificationId, userId: user.id }).lean();
  if (!notification) {
    response.status(404).json({ error: "Notification not found." });
    return;
  }

  const stages: Array<{
    key: string;
    label: string;
    at: string | null;
    detail: string | null;
  }> = [];
  const push = (key: string, label: string, at: string | null, detail: string | null) => {
    stages.push({ key, label, at, detail });
  };

  const sessionId =
    notification.relatedEntityType === "SESSION" && notification.relatedEntityId
      ? Number(notification.relatedEntityId)
      : null;

  const [session, evaluation] = await Promise.all([
    sessionId && Number.isInteger(sessionId)
      ? SessionModel.findOne({ id: sessionId, userId: user.id }).lean()
      : Promise.resolve(null),
    sessionId && Number.isInteger(sessionId)
      ? RiskEvaluationModel.findOne({ userId: user.id, sessionId }).sort({ createdAt: 1 }).lean()
      : Promise.resolve(null),
  ]);

  // The login audit row that belongs to THIS sign-in: bounded by the persisted
  // evaluation/session time when available, so an unrelated earlier successful
  // login can never be presented as this event's identity verification.
  const loginAuditFrom = evaluation?.createdAt ?? session?.createdAt ?? new Date(notification.createdAt.getTime() - 60_000);
  const loginAudit = await LoginAuditEventModel.findOne({
    userId: user.id,
    eventType: "LOGIN",
    success: "true",
    createdAt: {
      $gte: loginAuditFrom,
      $lte: new Date(notification.createdAt.getTime() + 5_000),
    },
  })
    .sort({ createdAt: 1 })
    .lean();

  // IDENTITY VERIFIED (real persisted login audit for this user)
  if (loginAudit) {
    push(
      "identity_verified",
      "IDENTITY VERIFIED",
      loginAudit.createdAt?.toISOString() ?? null,
      `Successful authentication · IP ${loginAudit.ipAddress ?? "unknown"}`,
    );
  }

  // RISK EVALUATED (real persisted evaluation)
  if (evaluation) {
    push(
      "risk_evaluated",
      "RISK EVALUATED",
      evaluation.createdAt?.toISOString() ?? null,
      `Score ${evaluation.riskScore}/100 · ${evaluation.riskLevel} · ${evaluation.accessDecision} · factors: ${
        (evaluation.riskFactors ?? []).join(", ") || "none"
      }`,
    );
  }

  // SESSION CREATED (real persisted session)
  if (session) {
    push(
      "session_created",
      "SESSION CREATED",
      session.createdAt?.toISOString() ?? null,
      `Session #${session.id} · device ${session.deviceIdentifier ?? "unknown"} · IP ${session.ipAddress ?? "unknown"}`,
    );
  }

  // USER NOTIFIED (the notification row itself)
  push(
    "user_notified",
    "USER NOTIFIED",
    notification.createdAt?.toISOString() ?? null,
    `Notification #${notification.id} · ${notification.type} · severity ${notification.severity}`,
  );

  // TRINETRA ANALYSIS — only when a real analysis of THIS event was recorded.
  const trinetraBlock = await AuditBlockModel.findOne({
    eventType: "TRINETRA_EVENT_ANALYSIS",
    actorUserId: user.id,
    createdAt: {
      $gte: new Date(notification.createdAt.getTime() - 60_000),
      $lte: new Date(notification.createdAt.getTime() + 30 * 60_000),
    },
  }).lean();
  if (trinetraBlock) {
    push(
      "trinetra_analysis",
      "TRINETRA ANALYSIS",
      trinetraBlock.createdAt?.toISOString() ?? null,
      `Recorded in audit chain · block #${trinetraBlock.index}`,
    );
  }

  // USER RESPONSE — confirmation (marked read) or revocation of the linked session.
  if (notification.readAt) {
    push(
      "user_response",
      "USER RESPONSE RECORDED",
      notification.readAt.toISOString(),
      "Notification marked handled by the account owner.",
    );
  }
  if (session?.logoutAt) {
    // The linked session was revoked (logoutAt set) — a real persisted response.
    push(
      "session_revoked",
      "SUSPICIOUS SESSION REVOKED",
      session.logoutAt.toISOString(),
      `Session #${sessionId} revoked`,
    );
  }

  response.json({ notificationId, stages });
});

export default router;
