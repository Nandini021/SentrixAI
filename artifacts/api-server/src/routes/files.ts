/**
 * My Files — personal secure file storage.
 *
 * Uses the EXACT SAME storage abstraction (evidence-storage.ts) and the
 * EXACT SAME unauthorized-access pipeline (ResourceAccessEvent → Zero Trust →
 * audit block → 403) as the Evidence Vault.
 *
 * No static analysis or IOC extraction runs on these files.
 * 100 MB per-file cap (suitable for a laptop-hosted demo).
 */

import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import {
  PersonalFileModel,
  ResourceAccessEventModel,
  type User,
} from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { appendAuditBlock } from "../lib/audit";
import {
  saveEvidenceFile,
  readEvidenceFile,
  deleteEvidenceFile,
} from "../lib/evidence-storage";
import { evaluateResourceAccessRisk, persistRiskEvaluation } from "../lib/risk";
import { recordRiskSecurityEvent } from "../lib/security-events";
import {
  createUnauthorizedFileAccessNotification,
} from "../lib/notifications";
import { approxLocationString } from "../lib/geo";
import { deriveCategory } from "@workspace/db";

const router: IRouter = Router();
router.use(requireAuth);

const FILE_SIZE_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB

// Allowlist of MIME types — prevents dangerous executable types
const ALLOWED_MIME_TYPES = new Set([
  // Images
  "image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "image/bmp",
  // Video
  "video/mp4", "video/webm", "video/quicktime", "video/x-msvideo",
  // Audio
  "audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg", "audio/webm",
  // Documents
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  // Text / Code
  "text/plain", "text/html", "text/css", "text/javascript", "text/typescript",
  "text/csv", "text/x-python", "text/xml", "application/xml",
  // Data
  "application/json",
  // Archives (static — never extracted or executed)
  "application/zip", "application/x-zip-compressed", "application/x-tar",
  "application/gzip", "application/x-7z-compressed",
]);

const uploadSchema = z.object({
  originalFilename: z.string().min(1).max(255),
  contentBase64: z.string().min(1),
  mimeType: z.string().default("application/octet-stream"),
});

// POST /api/files — upload a personal file
router.post("/files", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const parsed = uploadSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid upload payload: filename and contentBase64 required." });
    return;
  }

  const { originalFilename, contentBase64, mimeType } = parsed.data;

  // MIME type allowlist — reject dangerous types upfront
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    response.status(415).json({ error: `File type '${normalizedMime}' is not permitted for personal storage.` });
    return;
  }

  let buffer: Buffer;
  try {
    const raw = contentBase64.includes(",") ? contentBase64.split(",")[1] : contentBase64;
    buffer = Buffer.from(raw, "base64");
  } catch {
    response.status(400).json({ error: "Invalid base64 encoded content." });
    return;
  }

  if (buffer.length > FILE_SIZE_LIMIT_BYTES) {
    response.status(413).json({ error: "File exceeds 100 MB personal storage limit." });
    return;
  }

  try {
    const stored = await saveEvidenceFile(originalFilename, buffer);
    const fileId = `FILE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const category = deriveCategory(normalizedMime);

    const file = await PersonalFileModel.create({
      fileId,
      ownerId: user.id,
      ownerEmail: user.email,
      originalFilename,
      safeFilename: stored.safeFilename,
      mimeType: normalizedMime,
      size: stored.size,
      sha256: stored.sha256,
      storageKey: stored.storageKey,
      category,
      uploadedAt: new Date(),
    });

    await appendAuditBlock({
      eventType: "PERSONAL_FILE_UPLOADED",
      actorUserId: user.id,
      createdByUserId: user.id,
      eventData: {
        fileId: file.fileId,
        filename: originalFilename,
        sha256: stored.sha256,
        size: stored.size,
        category,
      },
    });

    response.status(201).json({
      fileId: file.fileId,
      originalFilename: file.originalFilename,
      safeFilename: file.safeFilename,
      mimeType: file.mimeType,
      size: file.size,
      sha256: file.sha256,
      category: file.category,
      uploadedAt: file.uploadedAt,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to store file";
    response.status(500).json({ error: msg });
  }
});

// GET /api/files — list own files, paginated
router.get("/files", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const filter = user.role === "ADMIN" ? {} : { ownerId: user.id };

  const page = Math.max(1, Number(request.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(request.query.pageSize) || 25));
  const category = request.query.category as string | undefined;

  const activeFilter = category
    ? { ...filter, category }
    : filter;

  const total = await PersonalFileModel.countDocuments(activeFilter);
  const rows = await PersonalFileModel.find(activeFilter)
    .sort({ uploadedAt: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean();

  response.json({
    items: rows,
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  });
});

// GET /api/files/:id — get file metadata
router.get("/files/:id", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const file = await PersonalFileModel.findOne({ fileId: id }).lean();

  if (!file) {
    response.status(404).json({ error: "File not found." });
    return;
  }

  // Authorization: owner or ADMIN only
  if (user.role !== "ADMIN" && file.ownerId !== user.id) {
    const ip = request.ip?.trim() || "unknown-ip";
    const deviceId =
      request.get("x-device-id")?.trim().slice(0, 240) ||
      request.get("user-agent")?.slice(0, 240) ||
      "unknown-device";
    const approxLoc = approxLocationString(ip);

    // Record unauthorized access event — SAME pipeline as Evidence Vault
    const accessEvent = await ResourceAccessEventModel.create({
      id: `RAE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      resourceType: "PERSONAL_FILE",
      resourceId: file.fileId,
      resourceOwnerId: file.ownerId,
      requesterUserId: user.id,
      requesterEmail: user.email,
      action: "VIEW",
      decision: "DENY",
      reason: "Unauthorized attempt to access private file belonging to another operator.",
      ipAddress: ip,
      deviceIdentifier: deviceId,
      riskScore: 75,
    });

    // Feed to Zero Trust risk engine
    const evaluation = await evaluateResourceAccessRisk(user, request, file.fileId, "PERSONAL_FILE");
    evaluation.riskScore = Math.max(evaluation.riskScore, 75);
    evaluation.riskFactors.push("unauthorized_file_access_denial");
    await persistRiskEvaluation(evaluation, response.locals.sessionId ?? null);

    await recordRiskSecurityEvent({
      user,
      request,
      evaluation,
      eventType: "UNAUTHORIZED_FILE_ACCESS_ATTEMPT",
      forceAlert: true,
    });

    await appendAuditBlock({
      eventType: "UNAUTHORIZED_FILE_ACCESS_ATTEMPT",
      actorUserId: user.id,
      createdByUserId: user.id,
      eventData: {
        resourceId: file.fileId,
        resourceType: "PERSONAL_FILE",
        ownerUserId: file.ownerId,
        requesterUserId: user.id,
        decision: "DENY",
        accessEventId: accessEvent.id,
      },
    });

    // Notify the file owner
    await createUnauthorizedFileAccessNotification({
      ownerUserId: file.ownerId,
      fileId: file.fileId,
      filename: file.originalFilename,
      approxLocation: approxLoc,
    });

    response.status(403).json({ error: "Forbidden: You are not authorized to access this file." });
    return;
  }

  // Update lastAccessedAt for the owner
  await PersonalFileModel.updateOne({ fileId: id }, { lastAccessedAt: new Date() });
  response.json(file);
});

// GET /api/files/:id/download — download file content
router.get("/files/:id/download", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const file = await PersonalFileModel.findOne({ fileId: id }).lean();

  if (!file) {
    response.status(404).json({ error: "File not found." });
    return;
  }

  if (user.role !== "ADMIN" && file.ownerId !== user.id) {
    await ResourceAccessEventModel.create({
      id: `RAE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      resourceType: "PERSONAL_FILE",
      resourceId: file.fileId,
      resourceOwnerId: file.ownerId,
      requesterUserId: user.id,
      requesterEmail: user.email,
      action: "DOWNLOAD",
      decision: "DENY",
      reason: "Unauthorized attempt to download private file.",
      ipAddress: request.ip?.trim() || "unknown-ip",
      deviceIdentifier: request.get("user-agent")?.slice(0, 240) || "unknown-device",
      riskScore: 80,
    });

    await appendAuditBlock({
      eventType: "UNAUTHORIZED_FILE_DOWNLOAD_DENIED",
      actorUserId: user.id,
      eventData: { fileId: file.fileId, decision: "DENY" },
    });

    response.status(403).json({ error: "Forbidden: You are not authorized to download this file." });
    return;
  }

  try {
    const fileBuffer = await readEvidenceFile(file.storageKey);

    await PersonalFileModel.updateOne({ fileId: id }, { lastAccessedAt: new Date() });
    await appendAuditBlock({
      eventType: "PERSONAL_FILE_DOWNLOADED",
      actorUserId: user.id,
      eventData: { fileId: file.fileId, filename: file.originalFilename },
    });

    response.setHeader("Content-Type", file.mimeType || "application/octet-stream");
    response.setHeader("Content-Disposition", `attachment; filename="${file.safeFilename}"`);
    response.send(fileBuffer);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to retrieve file";
    response.status(500).json({ error: msg });
  }
});

// DELETE /api/files/:id — delete a personal file
router.delete("/files/:id", async (request: Request, response: Response): Promise<void> => {
  const user = response.locals.user as User;
  const id = request.params.id;
  const file = await PersonalFileModel.findOne({ fileId: id }).lean();

  if (!file) {
    response.status(404).json({ error: "File not found." });
    return;
  }

  if (user.role !== "ADMIN" && file.ownerId !== user.id) {
    response.status(403).json({ error: "Forbidden: You cannot delete this file." });
    return;
  }

  try {
    await deleteEvidenceFile(file.storageKey);
    await PersonalFileModel.deleteOne({ fileId: id });

    await appendAuditBlock({
      eventType: "PERSONAL_FILE_DELETED",
      actorUserId: user.id,
      eventData: { fileId: id, filename: file.originalFilename },
    });

    response.status(204).end();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to delete file";
    response.status(500).json({ error: msg });
  }
});

export default router;
