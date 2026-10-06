import { Router, type IRouter } from "express";
import { UserModel, SessionModel, AuthTokenModel, LoginAuditEventModel, type User } from "@workspace/db";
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
import {
  createLoginSuccessNotification,
  createLoginFailedNotification,
  createLoginBlockedNotification,
} from "../lib/notifications";
import { approxLocationString } from "../lib/geo";
import {
  notifyNewDeviceLogin,
  notifyLoginBlocked,
  notifyRepeatedFailedLogins,
  notifyPasswordChanged,
} from "../lib/mail-notifier";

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
  const existing = await UserModel.findOne({ email }).limit(1).lean();
  if (existing) {
    response.status(409).json({ error: "Unable to create this account with the provided details." });
    return;
  }
  const passwordHash = await hashPassword(parsed.data.password);
  const user = await UserModel.create({
    fullName: parsed.data.fullName.trim(),
    email,
    passwordHash,
    role: "USER",
    isActive: true,
    isEmailVerified: !emailProviderConfigured(),
  });
  const token = createOpaqueToken();
  await AuthTokenModel.create({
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
  const user = await UserModel.findOne({ email }).limit(1).lean();
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash)) || !user.isActive) {
    await recordLoginAudit({ userId: user?.id, eventType: "LOGIN", request, success: false, reason: "invalid_credentials" });
    await appendAuditBlock({ eventType: "AUTH_LOGIN_FAILED", actorUserId: user?.id, eventData: { reason: "invalid_credentials" } });
    if (user) {
      const ipAddress = request.ip?.trim().slice(0, 120) || "unknown-ip";
      const approxLocation = approxLocationString(ipAddress);
      const recentWindow = new Date(Date.now() - 15 * 60 * 1000);
      const failureCount = await LoginAuditEventModel.countDocuments({
        userId: user.id,
        eventType: "LOGIN",
        success: false,
        createdAt: { $gte: recentWindow },
      });
      await createLoginFailedNotification({
        userId: user.id,
        failureCount,
        approxLocation,
        reason: "invalid_credentials",
      });
      if (failureCount >= 3) {
        notifyRepeatedFailedLogins({ userId: user.id, failureCount, approxLocation });
      }
    }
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
    const approxLocation = approxLocationString(riskEvaluation.ipAddress);
    await createLoginBlockedNotification({
      userId: user.id,
      approxLocation,
      riskLevel: riskEvaluation.riskLevel,
    });
    notifyLoginBlocked({ userId: user.id, approxLocation, riskLevel: riskEvaluation.riskLevel });
    response.status(403).json({ error: "Sign-in blocked by security policy." });
    return;
  }
  const updatedUser = await UserModel.findOneAndUpdate({ id: user.id }, { lastLoginAt: new Date() }, { new: true }).lean();
  const sessionId = await createSession(response, updatedUser as User, request, parsed.data.rememberDevice ?? false);
  await persistRiskEvaluation(riskEvaluation, sessionId);
  await recordLoginAudit({ userId: user.id, eventType: "LOGIN", request, success: true });
  await appendAuditBlock({ eventType: "AUTH_LOGIN_SUCCEEDED", actorUserId: user.id, createdByUserId: user.id, eventData: { sessionId } });

  // Create login success notification for new device/IP
  const isNewDevice = riskEvaluation.riskFactors.includes("new_device");
  const isNewIp = riskEvaluation.riskFactors.includes("new_ip");
  const approxLocation = approxLocationString(riskEvaluation.ipAddress);
  await createLoginSuccessNotification({
    userId: user.id,
    sessionId,
    isNewDevice,
    isNewIp,
    approxLocation,
    deviceIdentifier: riskEvaluation.deviceIdentifier,
    ipAddress: riskEvaluation.ipAddress,
    riskScore: riskEvaluation.riskScore,
    riskLevel: riskEvaluation.riskLevel,
    accessDecision: riskEvaluation.accessDecision,
    riskFactors: riskEvaluation.riskFactors,
  });
  notifyNewDeviceLogin({
    userId: user.id,
    isNewDevice,
    deviceIdentifier: riskEvaluation.deviceIdentifier,
    ipAddress: riskEvaluation.ipAddress,
    approxLocation,
    riskScore: riskEvaluation.riskScore,
    riskLevel: riskEvaluation.riskLevel,
    accessDecision: riskEvaluation.accessDecision,
    riskFactors: riskEvaluation.riskFactors,
    sessionId,
  });

  response.json(
    LoginResponse.parse({
      authenticated: true,
      emailVerificationRequired: false,
      user: userResponse(updatedUser as User),
    }),
  );
});

router.post("/auth/logout", async (request, response): Promise<void> => {
  const token = request.cookies?.[SESSION_COOKIE];
  if (typeof token === "string") {
    await SessionModel.updateOne({ tokenHash: hashToken(token) }, { logoutAt: new Date() });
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
  const token = await AuthTokenModel.findOne({
    tokenHash: hashToken(parsed.data.token),
    kind: "EMAIL_VERIFICATION",
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  }).limit(1);
  if (!token) {
    response.status(400).json({ error: "That verification link is invalid or expired." });
    return;
  }
  await UserModel.findOneAndUpdate({ id: token.userId }, { isEmailVerified: true });
  await AuthTokenModel.findOneAndUpdate({ id: token.id }, { consumedAt: new Date() });
  response.json(VerifyEmailResponse.parse({ message: "Email verified. You can now sign in." }));
});

router.post("/auth/resend-verification", async (request, response): Promise<void> => {
  const parsed = ResendVerificationBody.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  const user = await UserModel.findOne({ email: parsed.data.email.trim().toLowerCase() }).limit(1).lean();
  if (user && !user.isEmailVerified) {
    const token = createOpaqueToken();
    await AuthTokenModel.create({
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
  const user = await UserModel.findOne({ email: parsed.data.email.trim().toLowerCase() }).limit(1).lean();
  if (user) {
    const token = createOpaqueToken();
    await AuthTokenModel.create({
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
  const token = await AuthTokenModel.findOne({
    tokenHash: hashToken(parsed.data.token),
    kind: "PASSWORD_RESET",
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  }).limit(1);
  if (!token) {
    response.status(400).json({ error: "The password reset link is invalid or expired." });
    return;
  }
  await UserModel.findOneAndUpdate({ id: token.userId }, { passwordHash: await hashPassword(parsed.data.password) });
  await AuthTokenModel.findOneAndUpdate({ id: token.id }, { consumedAt: new Date() });
  await SessionModel.updateMany({ userId: token.userId }, { logoutAt: new Date() });
  notifyPasswordChanged({ userId: token.userId });
  response.json(ResetPasswordResponse.parse({ message: "Password reset. You can now sign in." }));
});

export default router;