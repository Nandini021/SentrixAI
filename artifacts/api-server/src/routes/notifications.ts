/**
 * Security notification routes — in-app only, scoped to the requesting user.
 * All notifications are created from REAL backend events — never hardcoded.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { RiskEvaluationModel, SecurityNotificationModel, SessionModel, type User } from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { subscribeSecurityEvents, currentSecurityEventSeq, type SecurityEventPayload } from "../lib/event-bus";
import { approxLocationString } from "../lib/geo";

const router: IRouter = Router();
router.use(requireAuth);
const streamEpoch = randomUUID();

const enum StreamScope {
  /** USER-role connections: only their own notifications. */
  User = "user",
  /** ADMIN-role connections: alert/incident fan-out for the command center. */
  Admin = "admin",
}

interface StreamClient {
  userId: number;
  scope: StreamScope;
  write: (chunk: string) => void;
}

const streamClients = new Set<StreamClient>();
let heartbeatTimer: NodeJS.Timeout | null = null;

function startHeartbeat(): void {
  if (heartbeatTimer) return;
  // Named heartbeat events (not comments) so clients can measure stream
  // liveness honestly — a silent dead connection must surface as RECONNECTING.
  heartbeatTimer = setInterval(() => {
    for (const client of streamClients) {
      try {
        client.write("event: ping\ndata: {}\n\n");
      } catch {
        streamClients.delete(client);
      }
    }
  }, 25_000);
}

function stopHeartbeatIfIdle(): void {
  if (heartbeatTimer && streamClients.size === 0) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

/**
 * Delivers one event to one client, enforcing scope: USER connections receive
 * only their own notifications; ADMIN connections receive the admin-scope
 * alert/incident fan-out. Nothing ever crosses scopes.
 */
function deliverToClient(client: StreamClient, event: SecurityEventPayload): void {
  const allowed =
    client.scope === StreamScope.User
      ? event.kind === "notification" && event.userId === client.userId
      : event.kind === "alert" || event.kind === "incident";
  if (!allowed) return;
  client.write(`id: ${streamEpoch}:${event.seq}\nevent: security-event\ndata: ${JSON.stringify(event)}\n\n`);
}

// GET /api/notifications/stream — Server-Sent Events channel for real-time
// security notifications (user scope) and alerts/incidents (admin scope).
router.get("/notifications/stream", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const scope = user.role === "ADMIN" ? StreamScope.Admin : StreamScope.User;

  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  response.flushHeaders();

  const client: StreamClient = {
    userId: user.id,
    scope,
    write: (chunk) => {
      if (!closed) response.write(chunk);
    },
  };

  // Reconnect dedup: the client sends the seq watermark it has already seen;
  // events with seq <= that are not re-sent (no duplicate UI state).
  const cursor = String(request.query.lastEventId ?? request.get("last-event-id") ?? "");
  const cursorPrefix = `${streamEpoch}:`;
  const lastSeq = cursor.startsWith(cursorPrefix) ? Number(cursor.slice(cursorPrefix.length)) || 0 : 0;

  let closed = false;

  // Register BEFORE the catch-up query so a persist→emit race cannot drop an event.
  streamClients.add(client);
  const unsubscribe = subscribeSecurityEvents((event) => {
    if (event.seq <= lastSeq) return; // already delivered before this reconnect
    try {
      deliverToClient(client, event);
    } catch {
      streamClients.delete(client);
    }
  });
  startHeartbeat();

  // Catch-up: any of this user's own unread notifications created within the
  // last minutes are replayed as SSE events (clients dedupe by notification id).
  // Admin connections skip notification catch-up — they only receive alerts.
  if (scope === StreamScope.User) {
    try {
      const since = new Date(Date.now() - 10 * 60_000);
      const catchUp = await SecurityNotificationModel.find({
        userId: user.id,
        readAt: null,
        createdAt: { $gte: since },
      })
        .sort({ createdAt: 1 })
        .limit(10)
        .lean();
      for (const row of catchUp) {
        client.write(
          `id: ${streamEpoch}:${currentSecurityEventSeq()}\nevent: security-event\ndata: ${JSON.stringify({
            kind: "notification",
            userId: row.userId,
            eventId: String(row.id),
            at: row.createdAt?.toISOString() ?? new Date().toISOString(),
          })}\n\n`,
        );
      }
    } catch {
      // Catch-up is best-effort; the client's initial fetch remains authoritative.
    }
  }

  // Announce the live connection and surface the current watermark.
  response.write(`event: ready\ndata: ${JSON.stringify({ seq: currentSecurityEventSeq() })}\n\n`);

  request.on("close", () => {
    closed = true;
    unsubscribe();
    streamClients.delete(client);
    stopHeartbeatIfIdle();
    try {
      response.end();
    } catch {
      // Already closed
    }
  });
});

function isLoopbackIp(ip: string | null | undefined): boolean {
  if (!ip) return false;
  const clean = ip.replace(/^::ffff:/, ""); // IPv4-mapped IPv6
  return clean === "::1" || clean === "127.0.0.1";
}

/**
 * Resolves each notification's OWN persisted security context from the database:
 * notification → its related session (relatedEntityType "SESSION") → the
 * login-time risk evaluation recorded for THAT session (the earliest evaluation
 * of the session — later resource-access evaluations of the same session are
 * separate events). Never a global "latest" evaluation.
 */
async function resolveNotificationContexts(
  userId: number,
  rows: Array<{
    type: string;
    relatedEntityType: string | null;
    relatedEntityId: string | null;
    approxLocation: string | null;
  }>,
): Promise<Map<number, unknown>> {
  const contexts = new Map<number, unknown>();

  const sessionIds = Array.from(
    new Set(
      rows
        .filter((row) => row.relatedEntityType === "SESSION" && row.relatedEntityId)
        .map((row) => Number(row.relatedEntityId))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );
  if (sessionIds.length === 0) return contexts;

  const [sessions, evaluations] = await Promise.all([
    SessionModel.find({ id: { $in: sessionIds }, userId }).lean(),
    RiskEvaluationModel.find({ userId, sessionId: { $in: sessionIds } })
      .sort({ createdAt: 1 }) // earliest = the login-time evaluation for that session
      .lean(),
  ]);

  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const loginEvaluationBySessionId = new Map<number, (typeof evaluations)[number]>();
  for (const evaluation of evaluations) {
    if (evaluation.sessionId !== null && !loginEvaluationBySessionId.has(evaluation.sessionId)) {
      loginEvaluationBySessionId.set(evaluation.sessionId, evaluation);
    }
  }

  rows.forEach((row, index) => {
    if (row.relatedEntityType !== "SESSION" || !row.relatedEntityId) return;
    const sessionId = Number(row.relatedEntityId);
    if (!Number.isInteger(sessionId) || sessionId <= 0) return;

    const session = sessionById.get(sessionId) ?? null;
    const evaluation = loginEvaluationBySessionId.get(sessionId) ?? null;
    const ipAddress = evaluation?.ipAddress ?? session?.ipAddress ?? null;

    contexts.set(index, {
      // true when this notification's own session/evaluation were found in the DB
      resolved: Boolean(session || evaluation),
      sessionId: session ? session.id : sessionId,
      eventType: row.type,
      device: evaluation?.deviceIdentifier ?? session?.deviceIdentifier ?? null,
      ipAddress,
      approxLocation:
        row.approxLocation ?? (ipAddress ? approxLocationString(ipAddress) : null),
      localNetwork: isLoopbackIp(ipAddress),
      riskScore: evaluation?.riskScore ?? null,
      riskLevel: evaluation?.riskLevel ?? null,
      accessDecision: evaluation?.accessDecision ?? null,
      riskFactors: evaluation?.riskFactors ?? [],
      timestamp: (evaluation?.createdAt ?? session?.createdAt ?? null)?.toISOString() ?? null,
    });
  });

  return contexts;
}

// GET /api/notifications — list recent notifications for the authenticated user
router.get("/notifications", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;

  const page = Math.max(1, Number(request.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(request.query.pageSize) || 20));
  const unreadOnly = request.query.unread === "true";

  const filter: Record<string, unknown> = { userId: user.id };
  if (unreadOnly) filter.readAt = null;

  const total = await SecurityNotificationModel.countDocuments(filter);
  const rows = await SecurityNotificationModel.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean();

  const unreadCount = await SecurityNotificationModel.countDocuments({
    userId: user.id,
    readAt: null,
  });

  const contexts = await resolveNotificationContexts(user.id, rows);
  const items = rows.map((row, index) => ({ ...row, context: contexts.get(index) ?? null }));

  response.json({
    items,
    unreadCount,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  });
});

// POST /api/notifications/:id/read — mark a notification as read
router.post("/notifications/:id/read", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = Number(request.params.id);

  if (Number.isNaN(id)) {
    response.status(400).json({ error: "Invalid notification ID." });
    return;
  }

  const notification = await SecurityNotificationModel.findOne({
    id,
    userId: user.id, // Scoped to the requesting user — cannot mark other users' notifications
  });

  if (!notification) {
    response.status(404).json({ error: "Notification not found." });
    return;
  }

  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }

  response.json({ id: notification.id, readAt: notification.readAt });
});

// POST /api/notifications/read-all — mark all as read
router.post("/notifications/read-all", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;

  await SecurityNotificationModel.updateMany(
    { userId: user.id, readAt: null },
    { readAt: new Date() }
  );

  response.json({ message: "All notifications marked as read." });
});

export default router;
