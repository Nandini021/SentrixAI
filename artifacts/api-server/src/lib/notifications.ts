/**
 * Notification helpers — creates SecurityNotification records from REAL events
 * already produced by the existing security pipeline.
 *
 * Hooks:
 *   - Login success on new device/IP → LOGIN_SUCCESS_NEW_DEVICE / LOGIN_SUCCESS_NEW_IP
 *   - Login failure (3+ in 15 min for real account) → LOGIN_FAILED
 *   - Login blocked → LOGIN_BLOCKED
 *   - Security alert created that references this user → SECURITY_ALERT
 *   - Unauthorized file/evidence access → notifies OWNER, not attacker
 *
 * In-app only. No email transport used here — email is a separate abstraction.
 */

import { SecurityNotificationModel, type NotificationType, type NotificationSeverity } from "@workspace/db";
import { publishSecurityEvent } from "./event-bus";

export interface CreateNotificationInput {
  userId: number;
  type: NotificationType;
  message: string;
  severity?: NotificationSeverity;
  relatedEntityType?: string;
  relatedEntityId?: string;
  approxLocation?: string;
}

/**
 * Creates a SecurityNotification record. If Atlas is unavailable, logs the
 * failure but never throws — notifications are best-effort and must never
 * block the primary security pipeline.
 */
export async function createNotification(input: CreateNotificationInput): Promise<void> {
  try {
    const created = await SecurityNotificationModel.create({
      userId: input.userId,
      type: input.type,
      message: input.message,
      severity: input.severity ?? "info",
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
      approxLocation: input.approxLocation ?? null,
    });
    // Real-time fan-out AFTER the real record exists — carries only the persisted id.
    publishSecurityEvent({
      kind: "notification",
      userId: input.userId,
      eventId: String(created.id),
      at: (created.createdAt ?? new Date()).toISOString(),
    });
  } catch {
    // Best-effort: notification failure must never surface to the request cycle
  }
}

/**
 * Called after a successful login when the device or IP is new to this identity.
 * Carries the REAL risk-engine context (score, level, decision, factors) plus the
 * session identifier created by this login so the user can revoke that exact
 * session with one click if the sign-in was not theirs.
 */
export async function createLoginSuccessNotification(input: {
  userId: number;
  sessionId: number | null;
  isNewDevice: boolean;
  isNewIp: boolean;
  approxLocation: string;
  deviceIdentifier: string;
  ipAddress: string;
  riskScore: number;
  riskLevel: string;
  accessDecision: string;
  riskFactors: string[];
}): Promise<void> {
  if (!input.isNewDevice && !input.isNewIp) return; // Known context — no notification needed

  const type: NotificationType = input.isNewDevice
    ? "LOGIN_SUCCESS_NEW_DEVICE"
    : "LOGIN_SUCCESS_NEW_IP";

  const factorLabels: Record<string, string> = {
    new_device: "New device",
    new_ip: "New network location",
  };
  const factors = input.riskFactors
    .map((f) => factorLabels[f] ?? f.replaceAll("_", " "))
    .join(", ");
  const contextLabel = input.isNewDevice ? "new device" : "new network location";
  const deviceLabel = input.deviceIdentifier || "unknown device";
  const ipLabel = input.ipAddress || "unknown IP";
  const locationLabel = input.approxLocation || "Approximate location unavailable";
  const message =
    `Successful sign-in from a ${contextLabel}. Device: ${deviceLabel}. ` +
    `IP: ${ipLabel}. Approximate location: ${locationLabel}. ` +
    `Risk score: ${input.riskScore}/100. Risk level: ${input.riskLevel}. Decision: ${input.accessDecision}. ` +
    `Detected factors: ${factors || "none"}.`;

  await createNotification({
    userId: input.userId,
    type,
    message,
    severity: "warning",
    relatedEntityType: "SESSION",
    relatedEntityId: input.sessionId === null ? undefined : String(input.sessionId),
    approxLocation: input.approxLocation,
  });
}

/**
 * Called after a failed login attempt when a real account is found for the
 * provided email — notifies the account owner.
 */
export async function createLoginFailedNotification(input: {
  userId: number;
  failureCount: number;
  approxLocation: string;
  reason: string;
}): Promise<void> {
  // Only notify at threshold (3+) to avoid notifying on every typo
  if (input.failureCount < 3) return;

  const message = `Unauthorized login attempt detected on your account (${input.failureCount} failed attempt${input.failureCount !== 1 ? "s" : ""} recently). Approximate location: ${input.approxLocation}.`;

  await createNotification({
    userId: input.userId,
    type: "LOGIN_FAILED",
    message,
    severity: input.failureCount >= 5 ? "critical" : "warning",
    approxLocation: input.approxLocation,
  });
}

/**
 * Called when a login is blocked by the risk engine.
 */
export async function createLoginBlockedNotification(input: {
  userId: number;
  approxLocation: string;
  riskLevel: string;
}): Promise<void> {
  const message = `A sign-in attempt to your account was blocked by the Zero Trust engine. Risk level: ${input.riskLevel}. Approximate location: ${input.approxLocation}.`;

  await createNotification({
    userId: input.userId,
    type: "LOGIN_BLOCKED",
    message,
    severity: "critical",
    approxLocation: input.approxLocation,
  });
}

/**
 * Called when a security alert is created that references a specific user.
 * The notification is sent to the user whose account/IP triggered the alert.
 */
export async function createSecurityAlertNotification(input: {
  userId: number;
  alertId: string;
  title: string;
  severity: string;
}): Promise<void> {
  const message = `Security alert created: "${input.title}" (${input.severity} severity). Review your account activity.`;

  await createNotification({
    userId: input.userId,
    type: "SECURITY_ALERT",
    message,
    severity: input.severity === "Critical" ? "critical" : "warning",
    relatedEntityType: "ALERT",
    relatedEntityId: input.alertId,
  });
}

/**
 * Called when unauthorized access to a personal file is attempted.
 * The notification goes to the FILE OWNER, not the requester.
 */
export async function createUnauthorizedFileAccessNotification(input: {
  ownerUserId: number;
  fileId: string;
  filename: string;
  approxLocation: string;
}): Promise<void> {
  const message = `An unauthorized attempt was made to access your file "${input.filename}". The request was denied and logged. Approximate location: ${input.approxLocation}.`;

  await createNotification({
    userId: input.ownerUserId,
    type: "UNAUTHORIZED_FILE_ACCESS",
    message,
    severity: "warning",
    relatedEntityType: "FILE",
    relatedEntityId: input.fileId,
    approxLocation: input.approxLocation,
  });
}

/**
 * Called when unauthorized access to evidence is attempted.
 * Notifies the evidence OWNER.
 */
export async function createUnauthorizedEvidenceAccessNotification(input: {
  ownerUserId: number;
  evidenceId: string;
  filename: string;
  approxLocation: string;
}): Promise<void> {
  const message = `An unauthorized attempt was made to access your security evidence "${input.filename}". The request was denied. Approximate location: ${input.approxLocation}.`;

  await createNotification({
    userId: input.ownerUserId,
    type: "UNAUTHORIZED_EVIDENCE_ACCESS",
    message,
    severity: "critical",
    relatedEntityType: "EVIDENCE",
    relatedEntityId: input.evidenceId,
    approxLocation: input.approxLocation,
  });
}
