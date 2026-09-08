import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, authTokensTable, loginAuditEventsTable, securityBlocksTable, sessionsTable, usersTable, type User } from "@workspace/db";

const SESSION_COOKIE = "sentrix_session";
const SHORT_SESSION_MS = 8 * 60 * 60 * 1000;
const LONG_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

declare global {
  namespace Express {
    interface Locals {
      user?: User;
      sessionId?: number;
    }
  }
}

export function emailProviderConfigured(): boolean {
  // Account verification/reset tokens are persisted, but no mail transport is implemented.
  // Reporting provider readiness here would claim delivery that the server cannot perform.
  return false;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

function scryptAsync(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey as Buffer);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, 64, { N: 16_384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, n, r, p, saltText, hashText] = encoded.split("$");
  if (algorithm !== "scrypt" || !n || !r || !p || !saltText || !hashText) return false;
  try {
    const expected = Buffer.from(hashText, "base64url");
    const actual = await scryptAsync(password, Buffer.from(saltText, "base64url"), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export async function createSession(
  res: Response,
  user: User,
  request: Request,
  rememberDevice: boolean,
): Promise<number> {
  const token = createOpaqueToken();
  const maxAge = rememberDevice ? LONG_SESSION_MS : SHORT_SESSION_MS;
  const expiresAt = new Date(Date.now() + maxAge);
  const [session] = await db
    .insert(sessionsTable)
    .values({
      userId: user.id,
      tokenHash: hashToken(token),
      deviceIdentifier:
        request.get("x-device-id")?.trim().slice(0, 240) ??
        request.get("sec-ch-ua")?.slice(0, 240) ??
        request.get("user-agent")?.slice(0, 240) ??
        null,
      ipAddress: request.ip?.slice(0, 120) ?? null,
      userAgent: request.get("user-agent")?.slice(0, 500) ?? null,
      expiresAt,
    })
    .returning({ id: sessionsTable.id });
  res.cookie(SESSION_COOKIE, token, cookieOptions(maxAge));
  res.locals.sessionId = session.id;
  return session.id;
}

export async function getSessionUser(request: Request): Promise<{ user: User; sessionId: number } | null> {
  const token = request.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || token.length < 20) return null;
  const ipAddress = request.ip?.slice(0, 120) ?? null;
  if (ipAddress) {
    const [ipBlock] = await db
      .select({ id: securityBlocksTable.id })
      .from(securityBlocksTable)
      .where(and(eq(securityBlocksTable.blockType, "IP"), eq(securityBlocksTable.ipAddress, ipAddress), isNull(securityBlocksTable.revokedAt)))
      .limit(1);
    if (ipBlock) return null;
  }
  const [row] = await db
    .select({ session: sessionsTable, user: usersTable })
    .from(sessionsTable)
    .innerJoin(usersTable, eq(usersTable.id, sessionsTable.userId))
    .where(
      and(
        eq(sessionsTable.tokenHash, hashToken(token)),
        isNull(sessionsTable.logoutAt),
        gt(sessionsTable.expiresAt, new Date()),
        eq(usersTable.isActive, true),
        eq(usersTable.isBlocked, false),
      ),
    )
    .limit(1);
  if (!row) return null;
  await db
    .update(sessionsTable)
    .set({ lastSeenAt: new Date() })
    .where(eq(sessionsTable.id, row.session.id));
  return { user: row.user, sessionId: row.session.id };
}

export async function requireAuth(request: Request, response: Response, next: NextFunction): Promise<void> {
  const session = await getSessionUser(request);
  if (!session) {
    response.status(401).json({ error: "Authentication required." });
    return;
  }
  response.locals.user = session.user;
  response.locals.sessionId = session.sessionId;
  next();
}

export async function requireAdmin(request: Request, response: Response, next: NextFunction): Promise<void> {
  await requireAuth(request, response, () => {
    if (response.locals.user?.role !== "ADMIN") {
      response.status(403).json({ error: "Administrator access required." });
      return;
    }
    next();
  });
}

export async function recordLoginAudit(values: {
  userId?: number | null;
  eventType: string;
  request: Request;
  success: boolean;
  reason?: string;
}): Promise<void> {
  await db.insert(loginAuditEventsTable).values({
    userId: values.userId ?? null,
    eventType: values.eventType,
    ipAddress: values.request.ip?.slice(0, 120) ?? null,
    deviceIdentifier: values.request.get("sec-ch-ua")?.slice(0, 240) ?? null,
    userAgent: values.request.get("user-agent")?.slice(0, 500) ?? null,
    success: String(values.success),
    reason: values.reason?.slice(0, 240) ?? null,
  });
}

export function userResponse(user: User) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified,
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
}

export { SESSION_COOKIE };