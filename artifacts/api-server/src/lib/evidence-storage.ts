import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage", "evidence");

export function ensureStorageDirectory(): string {
  if (!fs.existsSync(STORAGE_ROOT)) {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true, mode: 0o700 });
  }
  return STORAGE_ROOT;
}

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || "unnamed_evidence.bin";
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function saveEvidenceFile(
  originalFilename: string,
  buffer: Buffer
): Promise<{
  storageKey: string;
  sha256: string;
  size: number;
  safeFilename: string;
  absolutePath: string;
}> {
  ensureStorageDirectory();

  const safeFilename = sanitizeFilename(originalFilename);
  const sha256 = computeSha256(buffer);
  const uniquePrefix = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
  const storageKey = `${uniquePrefix}_${safeFilename}`;
  const targetPath = path.join(STORAGE_ROOT, storageKey);

  // Path traversal check
  if (!targetPath.startsWith(STORAGE_ROOT)) {
    throw new Error("Invalid storage path destination.");
  }

  await fs.promises.writeFile(targetPath, buffer, { mode: 0o600 });

  return {
    storageKey,
    sha256,
    size: buffer.length,
    safeFilename,
    absolutePath: targetPath,
  };
}

export async function readEvidenceFile(storageKey: string): Promise<Buffer> {
  const sanitizedKey = path.basename(storageKey);
  const filePath = path.join(STORAGE_ROOT, sanitizedKey);

  if (!filePath.startsWith(STORAGE_ROOT) || !fs.existsSync(filePath)) {
    throw new Error("Evidence file not found in secure storage.");
  }

  return await fs.promises.readFile(filePath);
}

export async function deleteEvidenceFile(storageKey: string): Promise<void> {
  const sanitizedKey = path.basename(storageKey);
  const filePath = path.join(STORAGE_ROOT, sanitizedKey);

  if (filePath.startsWith(STORAGE_ROOT) && fs.existsSync(filePath)) {
    await fs.promises.unlink(filePath);
  }
}
