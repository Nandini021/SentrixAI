/**
 * Maps REAL security events to security-alert emails.
 *
 * Every function here is called only AFTER the corresponding database record
 * exists (notification / alert / block / password change) — the email describes
 * persisted facts and never fabricated ones. Delivery is fire-and-forget:
 * callers invoke these with `void`, and every failure resolves false + logs.
 *
 * Gate: emails go out only when `securityEmailConfigured()` is true (SMTP_HOST
 * + SMTP_FROM present). This is separate from auth's verification-email flag.
 */

import { UserModel } from "@workspace/db";
import { securityEmailConfigured, sendSecurityEmail } from "./mailer";
import { logger } from "./logger";

async function sendToUser(
  userId: number,
  build: (email: string) => { subject: string; heading: string; lines: string[] } | null,
): Promise<boolean> {
  try {
    if (!securityEmailConfigured()) return false;
    const user = await UserModel.findOne({ id: userId }).select({ email: 1 }).lean();
    if (!user?.email) return false;
    const content = build(user.email);
    if (!content) return false;
    return await sendSecurityEmail({ to: user.email, ...content });
  } catch (error) {
    logger.warn({ err: error, userId }, "Security email dispatch failed");
    return false;
  }
}

function riskLines(input: {
  deviceIdentifier?: string | null;
  ipAddress?: string | null;
  approxLocation?: string | null;
  riskScore?: number | null;
  riskLevel?: string | null;
  accessDecision?: string | null;
  riskFactors?: string[] | null;
  sessionId?: number | null;
}): string[] {
  const lines: string[] = [];
  if (input.deviceIdentifier) lines.push(`Device: ${input.deviceIdentifier}`);
  if (input.ipAddress) lines.push(`IP: ${input.ipAddress}`);
  if (input.approxLocation) lines.push(`Approximate location: ${input.approxLocation}`);
  if (typeof input.riskScore === "number") lines.push(`Risk score: ${input.riskScore}/100${input.riskLevel ? ` — ${input.riskLevel}` : ""}`);
  if (input.accessDecision) lines.push(`Zero Trust decision: ${input.accessDecision}`);
  if (input.riskFactors && input.riskFactors.length > 0) lines.push(`Risk factors: ${input.riskFactors.join(", ")}`);
  if (input.sessionId !== null && input.sessionId !== undefined) lines.push(`Session ID: #${input.sessionId}`);
  return lines;
}

/** New device / new network location sign-in (after LOGIN_SUCCESS_NEW_* notification is persisted). */
export function notifyNewDeviceLogin(input: {
  userId: number;
  isNewDevice: boolean;
  deviceIdentifier: string;
  ipAddress: string;
  approxLocation: string;
  riskScore: number;
  riskLevel: string;
  accessDecision: string;
  riskFactors: string[];
  sessionId: number | null;
}): void {
  void sendToUser(input.userId, () => ({
    subject: input.isNewDevice
      ? "SentrixAI: New device sign-in detected"
      : "SentrixAI: Sign-in from a new network location",
    heading: input.isNewDevice ? "New device sign-in detected" : "Sign-in from a new network location",
    lines: riskLines(input),
  }));
}

/** Sign-in attempt blocked by the Zero Trust engine (after LOGIN_BLOCKED notification). */
export function notifyLoginBlocked(input: { userId: number; approxLocation: string; riskLevel: string }): void {
  void sendToUser(input.userId, () => ({
    subject: "SentrixAI: Sign-in attempt blocked by security policy",
    heading: "A sign-in attempt to your account was blocked",
    lines: riskLines(input),
  }));
}

/** Repeated failed logins against the account (threshold met, after LOGIN_FAILED notification). */
export function notifyRepeatedFailedLogins(input: {
  userId: number;
  failureCount: number;
  approxLocation: string;
}): void {
  void sendToUser(input.userId, () => ({
    subject: "SentrixAI: Repeated failed sign-in attempts",
    heading: `Unauthorized sign-in attempts detected (${input.failureCount} recent failures)`,
    lines: [`Failed attempts (recent window): ${input.failureCount}`, `Approximate location: ${input.approxLocation}`],
  }));
}

/** High-risk security alert created for the account (after the alert record exists). */
export function notifySecurityAlert(input: {
  userId: number;
  alertId: string;
  severity: string;
  riskScore: number;
  riskLevel: string;
  riskFactors: string[];
  ipAddress: string | null;
  deviceIdentifier: string | null;
}): void {
  void sendToUser(input.userId, () => ({
    subject: `SentrixAI: Security alert ${input.alertId} (${input.severity})`,
    heading: `Security alert created — ${input.severity} severity (${input.alertId})`,
    lines: riskLines(input),
  }));
}

/** "No, secure my account" — user-side account protection activated (after USER_MARKED_UNAUTHORIZED). */
export function notifyAccountProtectionActivated(input: { userId: number; notificationId: number; sessionId: number | null }): void {
  void sendToUser(input.userId, () => ({
    subject: "SentrixAI: Account protection activated",
    heading: "ACCOUNT PROTECTION ACTIVATED",
    lines: [
      "Trigger: you reported the sign-in as not yours",
      `Related notification: #${input.notificationId}`,
      ...(input.sessionId !== null ? [`Suspicious session revoked: #${input.sessionId}`] : []),
      "The security event stays recorded in the SHA-256 hash-linked audit chain.",
    ],
  }));
}

/** Administrator blocked the account (after the USER security block is recorded). */
export function notifyAccountBlocked(input: { userId: number; reason: string }): void {
  void sendToUser(input.userId, () => ({
    subject: "SentrixAI: Account access blocked by security team",
    heading: "Your account has been blocked by a security administrator",
    lines: [`Reason: ${input.reason}`, "Contact your security team if you believe this was a mistake."],
  }));
}

/** Password changed via the reset flow (after the reset is applied and sessions revoked). */
export function notifyPasswordChanged(input: { userId: number }): void {
  void sendToUser(input.userId, () => ({
    subject: "SentrixAI: Your password was changed",
    heading: "Your account password was changed",
    lines: [
      "All active sessions were signed out as part of the reset.",
      "If you did not perform this change, secure your account immediately and contact your security team.",
    ],
  }));
}
