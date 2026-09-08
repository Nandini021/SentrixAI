import { Router, type IRouter } from "express";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, authTokensTable, sessionsTable, usersTable } from "@workspace/db";
import {
  ForgotPasswordBody,
  ForgotPasswordResponse,
  GetAuthStatusResponse,
  GetCurrentUserResponse,
  LoginBody,
  LoginResponse,
  RegisterBody,
  RegisterResponse,
  ResetPasswordBody,
  ResetPasswordResponse,
  ResendVerificationBody,
  ResendVerificationResponse,
  VerifyEmailBody,
  VerifyEmailResponse,
} from "@workspace/api-zod";
import {
  clearSessionCookie,
  createOpaqueToken,
  createSession,
  emailProviderConfigured,
  getSessionUser,
  hashPassword,
  hashToken,
  recordLoginAudit,
  userResponse,
  verifyPassword,
  SESSION_COOKIE,
} from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";
import { evaluateLoginRisk, persistRiskEvaluation } from "../lib/risk";
import { recordRiskSecurityEvent } from "../lib/security-events";

const router: IRouter = Router();
const genericLoginError = "Invalid email or password.";

router.get("/auth/status", (_request, response): void => {
  response.json(
    GetAuthStatusResponse.parse({
      emailProviderConfigured: emailProviderConfigured(),
      verificationRequired: emailProviderConfigured(),
    }),
  );
});

router.post("/auth/register", async (request, response): Promise<void> => {
  const parsed = RegisterBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Enter a valid name, email, and password of at least 12 characters." });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  if (parsed.data.password !== parsed.data.passwordConfirmation) {
    response.status(400).json({ error: "Passwords do not match." });
    return;
  }
  const [existing] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existing) {
    response.status(409).json({ error: "Unable to create this account with the provided details." });
    return;
  }
  const passwordHash = await hashPassword(parsed.data.password);
  const [user] = await db
    .insert(usersTable)
    .values({ fullName: parsed.data.fullName.trim(), email, passwordHash, role: "USER", isActive: true, isEmailVerified: !emailProviderConfigured() })
    .returning();
  const token = createOpaqueToken();
  await db.insert(authTokensTable).values({
    userId: user.id,
    kind: "EMAIL_VERIFICATION",
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const result = {
    authenticated: false,
    emailVerificationRequired: emailProviderConfigured(),
    user: userResponse(user),
  };
  response.status(201).json(RegisterResponse.parse(result));
});

router.post("/auth/login", async (request, response): Promise<void> => {
  const parsed = LoginBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(401).json({ error: genericLoginError });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash)) || !user.isActive) {
    await recordLoginAudit({ userId: user?.id, eventType: "LOGIN", request, success: false, reason: "invalid_credentials" });
    await appendAuditBlock({ eventType: "AUTH_LOGIN_FAILED", actorUserId: user?.id, eventData: { reason: "invalid_credentials" } });
    response.status(401).json({ error: genericLoginError });
    return;
  }
  if (emailProviderConfigured() && !user.isEmailVerified) {
    await recordLoginAudit({ userId: user.id, eventType: "LOGIN", request, success: false, reason: "email_not_verified" });
    await appendAuditBlock({ eventType: "AUTH_LOGIN_FAILED", actorUserId: user.id, eventData: { reason: "email_not_verified" } });
    response.status(403).json({ error: "Verify your email before signing in." });
    return;
  }
  const riskEvaluation = await evaluateLoginRisk(user, request);
  if (riskEvaluation.accessDecision === "RESTRICT" || riskEvaluation.accessDecision === "DENY") {
    await persistRiskEvaluation(riskEvaluation, null);
    await recordRiskSecurityEvent({ user, request, evaluation: riskEvaluation });
    await recordLoginAudit({
      userId: user.id,
      eventType: "LOGIN_RISK_DENIED",
      request,
      success: false,
      reason: `${riskEvaluation.riskLevel.toLowerCase()}_${riskEvaluation.riskScore}`,
    });
    await appendAuditBlock({ eventType: "AUTH_LOGIN_RISK_DENIED", actorUserId: user.id, eventData: { riskLevel: riskEvaluation.riskLevel, riskScore: riskEvaluation.riskScore } });
    response.status(403).json({ error: "Sign-in blocked by security policy." });
    return;
  }
  const [updatedUser] = await db.update(usersTable).set({ lastLoginAt: new Date() }).where(eq(usersTable.id, user.id)).returning();
  const sessionId = await createSession(response, updatedUser, request, parsed.data.rememberDevice ?? false);
  await persistRiskEvaluation(riskEvaluation, sessionId);
  await recordLoginAudit({ userId: user.id, eventType: "LOGIN", request, success: true });
  await appendAuditBlock({ eventType: "AUTH_LOGIN_SUCCEEDED", actorUserId: user.id, createdByUserId: user.id, eventData: { sessionId } });
  response.json(
    LoginResponse.parse({
      authenticated: true,
      emailVerificationRequired: false,
      user: userResponse(updatedUser),
    }),
  );
});

router.post("/auth/logout", async (request, response): Promise<void> => {
  const token = request.cookies?.[SESSION_COOKIE];
  if (typeof token === "string") {
    await db.update(sessionsTable).set({ logoutAt: new Date() }).where(eq(sessionsTable.tokenHash, hashToken(token)));
  }
  clearSessionCookie(response);
  await appendAuditBlock({ eventType: "AUTH_LOGOUT", eventData: { initiated: true } });
  response.sendStatus(204);
});

router.get("/auth/me", async (request, response): Promise<void> => {
  const session = await getSessionUser(request);
  if (!session) {
    response.status(401).json({ error: "Authentication required." });
    return;
  }
  response.json(GetCurrentUserResponse.parse(userResponse(session.user)));
});

router.post("/auth/verify-email", async (request, response): Promise<void> => {
  const parsed = VerifyEmailBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "That verification link is invalid or expired." });
    return;
  }
  const [token] = await db
    .select()
    .from(authTokensTable)
    .where(
      and(
        eq(authTokensTable.tokenHash, hashToken(parsed.data.token)),
        eq(authTokensTable.kind, "EMAIL_VERIFICATION"),
        isNull(authTokensTable.consumedAt),
        gt(authTokensTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!token) {
    response.status(400).json({ error: "That verification link is invalid or expired." });
    return;
  }
  await db.update(usersTable).set({ isEmailVerified: true }).where(eq(usersTable.id, token.userId));
  await db.update(authTokensTable).set({ consumedAt: new Date() }).where(eq(authTokensTable.id, token.id));
  response.json(VerifyEmailResponse.parse({ message: "Email verified. You can now sign in." }));
});

router.post("/auth/resend-verification", async (request, response): Promise<void> => {
  const parsed = ResendVerificationBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, parsed.data.email.trim().toLowerCase())).limit(1);
  if (user && !user.isEmailVerified) {
    const token = createOpaqueToken();
    await db.insert(authTokensTable).values({
      userId: user.id,
      kind: "EMAIL_VERIFICATION",
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
  }
  response.json(
    ResendVerificationResponse.parse({
      message: emailProviderConfigured()
        ? "If the account can receive mail, a verification message is on its way."
        : "Email delivery is not configured in this environment. No message was sent.",
    }),
  );
});

router.post("/auth/forgot-password", async (request, response): Promise<void> => {
  const parsed = ForgotPasswordBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, parsed.data.email.trim().toLowerCase())).limit(1);
  if (user) {
    const token = createOpaqueToken();
    await db.insert(authTokensTable).values({
      userId: user.id,
      kind: "PASSWORD_RESET",
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
  }
  response.json(
    ForgotPasswordResponse.parse({
      message: emailProviderConfigured()
        ? "If the account exists, password reset instructions are on the way."
        : "Email delivery is not configured in this environment. No message was sent.",
    }),
  );
});

router.post("/auth/reset-password", async (request, response): Promise<void> => {
  const parsed = ResetPasswordBody.safeParse(request.body);
  if (!parsed.success || parsed.data.password !== parsed.data.passwordConfirmation) {
    response.status(400).json({ error: "The password details are invalid or do not match." });
    return;
  }
  const [token] = await db
    .select()
    .from(authTokensTable)
    .where(
      and(
        eq(authTokensTable.tokenHash, hashToken(parsed.data.token)),
        eq(authTokensTable.kind, "PASSWORD_RESET"),
        isNull(authTokensTable.consumedAt),
        gt(authTokensTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!token) {
    response.status(400).json({ error: "The password reset link is invalid or expired." });
    return;
  }
  await db.update(usersTable).set({ passwordHash: await hashPassword(parsed.data.password) }).where(eq(usersTable.id, token.userId));
  await db.update(authTokensTable).set({ consumedAt: new Date() }).where(eq(authTokensTable.id, token.id));
  await db.update(sessionsTable).set({ logoutAt: new Date() }).where(eq(sessionsTable.userId, token.userId));
  response.json(ResetPasswordResponse.parse({ message: "Password reset. You can now sign in." }));
});

export default router;