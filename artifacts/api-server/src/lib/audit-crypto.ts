import { createHash } from "node:crypto";

export type AuditRecord = {
  index: number;
  timestamp: string;
  eventType: string;
  actorUserId: number | null;
  eventData: Record<string, unknown>;
  previousHash: string;
  currentHash: string;
};

type HashableAuditRecord = Omit<AuditRecord, "currentHash">;

const SECRET_KEYS = /password|token|secret|api.?key|credential|hash/i;

export function sanitizeAuditData(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const clean = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(clean);
    if (input && typeof input === "object") {
      return Object.fromEntries(
        Object.entries(input)
          .filter(([key]) => !SECRET_KEYS.test(key))
          .map(([key, child]) => [key, clean(child)]),
      );
    }
    return input;
  };
  return clean(value) as Record<string, unknown>;
}

export function deterministicJson(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(deterministicJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${deterministicJson(record[key])}`)
    .join(",")}}`;
}

export function calculateAuditHash(record: HashableAuditRecord): string {
  const hashInput = {
    index: record.index,
    timestamp: record.timestamp,
    eventType: record.eventType,
    actorUserId: record.actorUserId,
    eventData: record.eventData,
    previousHash: record.previousHash,
  };
  return createHash("sha256").update(deterministicJson(hashInput)).digest("hex");
}

export function verifyAuditChain(records: AuditRecord[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const sorted = [...records].sort((a, b) => a.index - b.index);
  const genesisHash = "0".repeat(64);

  if (!sorted.length || sorted[0]?.index !== 0) {
    errors.push("Invalid or missing genesis block.");
  }

  sorted.forEach((block, position) => {
    if (block.index !== position) errors.push(`Incorrect or missing block index near ${position}.`);
    const expectedPrevious = position === 0 ? genesisHash : sorted[position - 1]?.currentHash;
    if (block.previousHash !== expectedPrevious) {
      errors.push(`Broken previous-hash link at block ${block.index}.`);
    }
    const expectedHash = calculateAuditHash({
      index: block.index,
      timestamp: block.timestamp,
      eventType: block.eventType,
      actorUserId: block.actorUserId,
      eventData: block.eventData,
      previousHash: block.previousHash,
    });
    if (block.currentHash !== expectedHash) errors.push(`Hash mismatch at block ${block.index}.`);
    if (position === 0 && (block.eventType !== "GENESIS" || block.previousHash !== genesisHash)) {
      errors.push("Invalid genesis block.");
    }
  });

  return { valid: errors.length === 0, errors };
}