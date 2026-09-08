import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test, { after, before } from "node:test";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { eq, or } from "drizzle-orm";
import app from "../app.js";
import {
  auditBlocksTable,
  db,
  loginAuditEventsTable,
  pool,
  riskEvaluationsTable,
  usersTable,
} from "@workspace/db";

type ApiResponse = {
  user?: {
    id: number;
    role: string;
  };
};

type HttpMethod = "GET" | "PATCH" | "POST";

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
  assert.ok(process.env.DATABASE_URL, "authorization tests require the development DATABASE_URL");

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}/api`;
});

after(async () => {
  if (userId !== undefined) {
    await db.delete(riskEvaluationsTable).where(eq(riskEvaluationsTable.userId, userId));
    await db.delete(loginAuditEventsTable).where(eq(loginAuditEventsTable.userId, userId));
    await db.delete(auditBlocksTable).where(
      or(eq(auditBlocksTable.actorUserId, userId), eq(auditBlocksTable.createdByUserId, userId)),
    );
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  }
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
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

  const logout = await request("/auth/logout", { method: "POST", cookie });
  assert.equal(logout.status, 204);
});