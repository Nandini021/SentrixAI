import { AuditBlockModel, type AuditBlock } from "@workspace/db";
import {
  calculateAuditHash,
  deterministicJson,
  sanitizeAuditData,
  verifyAuditChain,
  type AuditRecord,
} from "./audit-crypto";

export { calculateAuditHash, deterministicJson, sanitizeAuditData, verifyAuditChain } from "./audit-crypto";
export type { AuditRecord } from "./audit-crypto";

function toSafeRecord(row: AuditBlock): AuditRecord {
  return {
    index: row.index,
    timestamp: row.timestamp,
    eventType: row.eventType,
    actorUserId: row.actorUserId,
    eventData: sanitizeAuditData(row.eventData),
    previousHash: row.previousHash,
    currentHash: row.currentHash || row.hash,
  };
}

export async function getAuditChain(): Promise<AuditRecord[]> {
  const rows = await AuditBlockModel.find().sort({ index: 1 }).lean();
  return rows.map(toSafeRecord);
}

export async function appendAuditBlock(input: {
  eventType: string;
  actorUserId?: number | null;
  eventData?: Record<string, unknown>;
  createdByUserId?: number | null;
}): Promise<AuditRecord> {
  let latest = await AuditBlockModel.findOne().sort({ index: -1 }).limit(1).lean();

  if (!latest) {
    const genesis: AuditRecord = {
      index: 0,
      timestamp: new Date().toISOString(),
      eventType: "GENESIS",
      actorUserId: null,
      eventData: { purpose: "SentrixAI private audit chain" },
      previousHash: "0".repeat(64),
      currentHash: "",
    };
    genesis.currentHash = calculateAuditHash(genesis);
    await AuditBlockModel.create({
      index: genesis.index,
      eventType: genesis.eventType,
      actorUserId: null,
      eventData: genesis.eventData,
      currentHash: genesis.currentHash,
      event: genesis.eventType,
      actor: "system",
      timestamp: genesis.timestamp,
      previousHash: genesis.previousHash,
      hash: genesis.currentHash,
      verified: true,
      createdByUserId: null,
    });
    latest = await AuditBlockModel.findOne().sort({ index: -1 }).limit(1).lean();
  }

  if (!latest) throw new Error("Unable to initialize audit genesis block.");

  const record: AuditRecord = {
    index: latest.index + 1,
    timestamp: new Date().toISOString(),
    eventType: input.eventType,
    actorUserId: input.actorUserId ?? null,
    eventData: sanitizeAuditData(input.eventData),
    previousHash: latest.currentHash || latest.hash,
    currentHash: "",
  };
  record.currentHash = calculateAuditHash(record);

  await AuditBlockModel.create({
    index: record.index,
    eventType: record.eventType,
    actorUserId: record.actorUserId,
    eventData: record.eventData,
    currentHash: record.currentHash,
    event: record.eventType,
    actor: String(record.actorUserId ?? "system"),
    timestamp: record.timestamp,
    previousHash: record.previousHash,
    hash: record.currentHash,
    verified: true,
    createdByUserId: input.createdByUserId ?? null,
  });

  return record;
}

export async function verifyChainIntegrity(): Promise<{ valid: boolean; errors: string[] }> {
  const rows = await AuditBlockModel.find().sort({ index: 1 }).lean();
  return verifyAuditChain(
    rows.map((row) => ({
      index: row.index,
      timestamp: row.timestamp,
      eventType: row.eventType,
      actorUserId: row.actorUserId,
      eventData: (row.eventData ?? {}) as Record<string, unknown>,
      previousHash: row.previousHash,
      currentHash: row.currentHash || row.hash,
    })),
  );
}