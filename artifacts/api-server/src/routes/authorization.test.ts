import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test, { after, before } from "node:test";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import app from "../app.js";
import {
  AuditBlockModel,
  LoginAuditEventModel,
  RiskEvaluationModel,
  SessionModel,
  UserModel,
  connectDb,
  disconnectDb,
} from "@workspace/db";

type ApiResponse = {
  user?: {
    id: number;
    role: string;
  };
};

type HttpMethod = "DELETE" | "GET" | "PATCH" | "POST";

const adminRoutes: Array<{ method: HttpMethod; path: string; body?: unknown }> = [
  { method: "POST", path: "/admin/simulate-attack" },
  { method: "GET", path: "/admin/audit/verify" },
  { method: "GET", path: "/admin/alerts" },
  { method: "GET", path: "/admin/alerts/missing-alert" },
  { method: "PATCH", path: "/admin/alerts/missing-alert", body: { status: "Resolved" } },
  { method: "GET", path: "/admin/incidents" },
  { method: "GET", path: "/admin/incidents/missing-incident" },
  { method: "PATCH", path: "/admin/incidents/missing-incident", body: { status: "Resolved" } },
  { method: "POST", path: "/admin/users/1/block", body: { reason: "authorization regression test" } },
  { method: "POST", path: "/admin/ips/block", body: { ipAddress: "192.0.2.1", reason: "authorization regression test" } },
  { method: "GET", path: "/admin/blocks" },
  { method: "GET", path: "/admin/ml/metadata" },
  { method: "POST", path: "/admin/ml/train" },
  { method: "POST", path: "/admin/ml/predict" },
  { method: "POST", path: "/admin/trinetra/explain" },
  { method: "GET", path: "/admin/threat-intelligence/ip?ip=192.0.2.1" },
  { method: "GET", path: "/admin/vulnerabilities?keyword=openssl" },
  { method: "GET", path: "/admin/compliance" },
  { method: "PATCH", path: "/admin/compliance/AUTH-01", body: { status: "PASS", evidenceNotes: "authorization regression test" } },
  { method: "GET", path: "/admin/forensics" },
  { method: "PATCH", path: "/workspace/alerts/missing-alert", body: { status: "Resolved" } },
  { method: "PATCH", path: "/workspace/incidents/missing-incident", body: { status: "Resolved" } },
];

const workspaceReadRoutes = [
  "/workspace/summary",
  "/workspace/alerts",
  "/workspace/risk-evaluations",
  "/workspace/incidents",
  "/workspace/audit-blocks",
  "/workspace/audit-chain",
] as const;

let server: Server | undefined;
let baseUrl = "";
let userId: number | undefined;

async function request(
  path: string,
  options: { method?: HttpMethod; cookie?: string; body?: unknown } = {},
): Promise<Response> {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  await response.arrayBuffer();
  return response;
}

before(async () => {
  assert.notEqual(process.env.NODE_ENV, "production", "authorization tests must never run against production");
  assert.ok(process.env.MONGODB_URI, "authorization tests require the development MONGODB_URI");

  // The app module does not open the MongoDB connection itself (that happens in
  // index.ts before listen). Tests import app directly, so open it here.
  await connectDb();

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}/api`;
});

after(async () => {
  if (userId !== undefined) {
    await RiskEvaluationModel.deleteMany({ userId });
    await LoginAuditEventModel.deleteMany({ userId });
    await SessionModel.deleteMany({ userId });
    // Audit blocks are strictly append-only: they are NEVER deleted, not even
    // for test accounts, because removing a block breaks the hash chain.
    await UserModel.deleteOne({ id: userId });
  }
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await disconnectDb();
});

test("a normal USER session cannot perform administrator actions", async () => {
  const identifier = randomUUID();
  const email = `authorization-test-${identifier}@example.invalid`;
  const password = `test-password-${identifier}-not-for-production`;

  const registration = await request("/auth/register", {
    method: "POST",
    body: {
      fullName: "Authorization Regression Test",
      email,
      password,
      passwordConfirmation: password,
    },
  });
  assert.equal(registration.status, 201);

  const loginResponse = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "sentrix-authorization-regression-test",
      "x-device-id": `authorization-test-${identifier}`,
    },
    body: JSON.stringify({ email, password, rememberDevice: false }),
  });
  const loginBody = (await loginResponse.json()) as ApiResponse;
  assert.equal(loginResponse.status, 200);
  assert.equal(loginBody.user?.role, "USER");
  assert.equal(typeof loginBody.user?.id, "number");
  userId = loginBody.user?.id;

  const setCookie = loginResponse.headers.get("set-cookie");
  assert.ok(setCookie, "login must issue a session cookie");
  const cookie = setCookie.split(";", 1)[0];

  const currentUser = await request("/auth/me", { cookie });
  assert.equal(currentUser.status, 200);

  for (const route of adminRoutes) {
    const response = await request(route.path, { method: route.method, cookie, body: route.body });
    assert.equal(response.status, 403, `${route.method} ${route.path} must reject USER sessions`);
  }

  for (const path of workspaceReadRoutes) {
    const response = await request(path, { cookie });
    assert.equal(response.status, 200, `${path} must remain readable by USER sessions`);
  }

  // Self-revocation reports its outcome so the client can leave the authenticated
  // workspace without a follow-up request using the now-invalid session cookie.
  const secondLogin = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "sentrix-self-revoke-regression-test",
      "x-device-id": `self-revoke-test-${identifier}`,
    },
    body: JSON.stringify({ email, password, rememberDevice: false }),
  });
  assert.equal(secondLogin.status, 200);
  const secondCookie = secondLogin.headers.get("set-cookie")?.split(";", 1)[0];
  assert.ok(secondCookie, "second login must issue a session cookie");

  const sessionsResponse = await fetch(`${baseUrl}/user/sessions`, { headers: { cookie: secondCookie } });
  const sessionsBody = (await sessionsResponse.json()) as { sessions?: Array<{ id: number; isCurrent: boolean }> };
  const currentSession = sessionsBody.sessions?.find((session) => session.isCurrent);
  assert.ok(currentSession, "the second login must be the current session");

  const notificationResponse = await fetch(`${baseUrl}/notifications`, { headers: { cookie: secondCookie } });
  const notificationBody = (await notificationResponse.json()) as {
    items?: Array<{ id: number; relatedEntityId: string | null; readAt: string | null }>;
  };
  const loginNotification = notificationBody.items?.find(
    (notification) => notification.relatedEntityId === String(currentSession.id) && !notification.readAt,
  );
  assert.ok(loginNotification, "the new-device login must persist its notification");

  const initialStreamResponse = await fetch(`${baseUrl}/notifications/stream`, {
    headers: { cookie: secondCookie },
  });
  assert.equal(initialStreamResponse.status, 200);
  const initialStreamReader = initialStreamResponse.body?.getReader();
  assert.ok(initialStreamReader, "the SSE stream must expose a readable body");
  const initialStreamChunk = new TextDecoder().decode((await initialStreamReader.read()).value);
  assert.ok(initialStreamChunk.includes(`"eventId":"${loginNotification.id}"`));
  const streamCursor = initialStreamChunk.match(/^id: ([^\r\n]+)/m)?.[1];
  assert.match(streamCursor ?? "", /.+:\d+$/, "SSE cursor must include the process epoch and sequence");
  await initialStreamReader.cancel();

  const reconnectResponse = await fetch(`${baseUrl}/notifications/stream`, {
    headers: { cookie: secondCookie, "last-event-id": streamCursor ?? "" },
  });
  const reconnectReader = reconnectResponse.body?.getReader();
  assert.ok(reconnectReader, "the SSE stream must reconnect");
  const replayChunk = new TextDecoder().decode((await reconnectReader.read()).value);
  assert.ok(replayChunk.includes(`"eventId":"${loginNotification.id}"`), "unread persisted event must catch up");
  let reconnectPrelude = replayChunk;
  while (!reconnectPrelude.includes("event: ready")) {
    reconnectPrelude += new TextDecoder().decode((await reconnectReader.read()).value);
  }
  const nextLiveEvent = reconnectReader.read();
  const thirdLogin = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "sentrix-sse-reconnect-regression-test",
      "x-device-id": `sse-reconnect-test-${identifier}`,
    },
    body: JSON.stringify({ email, password, rememberDevice: false }),
  });
  assert.equal(thirdLogin.status, 200);
  const liveChunk = new TextDecoder().decode((await nextLiveEvent).value);
  assert.match(liveChunk, /event: security-event/);
  assert.doesNotMatch(liveChunk, new RegExp(`\\"eventId\\":\\"${loginNotification.id}\\"`));
  await reconnectReader.cancel();

  const otherEmail = `authorization-other-${identifier}@example.invalid`;
  const otherRegistration = await request("/auth/register", {
    method: "POST",
    body: {
      fullName: "Authorization Isolation Test",
      email: otherEmail,
      password,
      passwordConfirmation: password,
    },
  });
  assert.equal(otherRegistration.status, 201);
  const otherLogin = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-device-id": `isolation-test-${identifier}` },
    body: JSON.stringify({ email: otherEmail, password, rememberDevice: false }),
  });
  assert.equal(otherLogin.status, 200);
  const otherCookie = otherLogin.headers.get("set-cookie")?.split(";", 1)[0];
  assert.ok(otherCookie, "the other account must receive its own session cookie");

  const crossUserRevoke = await fetch(`${baseUrl}/user/sessions/${currentSession.id}`, {
    method: "DELETE",
    headers: { cookie: otherCookie },
  });
  assert.equal(crossUserRevoke.status, 404, "one user cannot revoke another user's session");
  assert.equal((await request("/auth/me", { cookie: secondCookie })).status, 200);

  const selfRevoke = await fetch(`${baseUrl}/user/sessions/${currentSession.id}`, {
    method: "DELETE",
    headers: { cookie: secondCookie },
  });
  const selfRevokeBody = (await selfRevoke.json()) as { wasCurrentSession?: boolean };
  assert.equal(selfRevoke.status, 200);
  assert.equal(selfRevokeBody.wasCurrentSession, true);
  assert.equal((await request("/auth/me", { cookie: secondCookie })).status, 401);
  assert.equal((await request("/auth/me", { cookie })).status, 200, "another active session must remain valid");

  const logout = await request("/auth/logout", { method: "POST", cookie });
  assert.equal(logout.status, 204);
});
