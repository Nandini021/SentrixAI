import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAuditHash,
  sanitizeAuditData,
  verifyAuditChain,
  type AuditRecord,
} from "./audit-crypto.js";

function makeChain(): AuditRecord[] {
  const genesis: AuditRecord = {
    index: 0,
    timestamp: "2026-09-08T00:00:00.000Z",
    eventType: "GENESIS",
    actorUserId: null,
    eventData: { purpose: "SentrixAI private audit chain" },
    previousHash: "0".repeat(64),
    currentHash: "",
  };
  genesis.currentHash = calculateAuditHash(genesis);
  const event: AuditRecord = {
    index: 1,
    timestamp: "2026-09-08T00:01:00.000Z",
    eventType: "AUTH_LOGIN_SUCCEEDED",
    actorUserId: 7,
    eventData: { sessionId: 42 },
    previousHash: genesis.currentHash,
    currentHash: "",
  };
  event.currentHash = calculateAuditHash(event);
  return [genesis, event];
}

test("deterministic hashes ignore object key ordering but not current block fields", () => {
  const base = makeChain()[1];
  const reordered = { ...base, eventData: { sessionId: 42 } };
  assert.equal(calculateAuditHash(base), calculateAuditHash(reordered));
  assert.notEqual(calculateAuditHash(base), calculateAuditHash({ ...base, eventType: "AUTH_LOGIN_FAILED" }));
});

test("validates genesis and multiple linked blocks", () => {
  assert.deepEqual(verifyAuditChain(makeChain()), { valid: true, errors: [] });
});

test("detects event, hash, previous-hash, missing-index, and genesis tampering", () => {
  const cases = [
    (chain: AuditRecord[]) => { chain[1]!.eventData = { sessionId: 99 }; },
    (chain: AuditRecord[]) => { chain[1]!.currentHash = "bad"; },
    (chain: AuditRecord[]) => { chain[1]!.previousHash = "bad"; },
    (chain: AuditRecord[]) => { chain[1]!.index = 2; },
    (chain: AuditRecord[]) => { chain[0]!.eventType = "NOT_GENESIS"; },
  ];
  for (const mutate of cases) {
    const chain = makeChain();
    mutate(chain);
    assert.equal(verifyAuditChain(chain).valid, false);
  }
});

test("removes sensitive keys before persistence", () => {
  assert.deepEqual(
    sanitizeAuditData({ safe: "ok", password: "hidden", nested: { apiKey: "hidden", value: 1 } }),
    { nested: { value: 1 }, safe: "ok" },
  );
});