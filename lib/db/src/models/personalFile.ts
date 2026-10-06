import mongoose, { Schema, type Model } from "mongoose";

export const personalFileCategories = [
  "document",
  "image",
  "video",
  "audio",
  "code",
  "archive",
  "other",
] as const;
export type PersonalFileCategory = (typeof personalFileCategories)[number];

export function deriveCategory(mimeType: string): PersonalFileCategory {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (
    mimeType === "application/pdf" ||
    mimeType === "application/msword" ||
    mimeType.includes("officedocument") ||
    mimeType === "text/plain" ||
    mimeType === "text/csv"
  )
    return "document";
  if (
    mimeType === "application/zip" ||
    mimeType === "application/x-zip-compressed" ||
    mimeType === "application/x-tar" ||
    mimeType === "application/gzip"
  )
    return "archive";
  if (
    mimeType === "text/javascript" ||
    mimeType === "text/typescript" ||
    mimeType === "text/html" ||
    mimeType === "text/css" ||
    mimeType === "application/json" ||
    mimeType === "text/x-python" ||
    mimeType.startsWith("text/")
  )
    return "code";
  return "other";
}

export interface PersonalFile {
  fileId: string;
  ownerId: number;
  ownerEmail: string;
  originalFilename: string;
  safeFilename: string;
  mimeType: string;
  size: number;
  sha256: string;
  storageKey: string;
  category: PersonalFileCategory;
  uploadedAt: Date;
  lastAccessedAt: Date | null;
}

const personalFileSchema = new Schema<PersonalFile>(
  {
    fileId: { type: String, required: true, unique: true, index: true },
    ownerId: { type: Number, required: true, index: true },
    ownerEmail: { type: String, required: true, index: true },
    originalFilename: { type: String, required: true },
    safeFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    sha256: { type: String, required: true, index: true },
    storageKey: { type: String, required: true },
    category: {
      type: String,
      enum: personalFileCategories,
      default: "other",
    },
    uploadedAt: { type: Date, default: Date.now, index: true },
    lastAccessedAt: { type: Date, default: null },
  },
  {
    versionKey: false,
  }
);

export const PersonalFileModel: Model<PersonalFile> =
  (mongoose.models.PersonalFile as Model<PersonalFile>) ||
  mongoose.model<PersonalFile>("PersonalFile", personalFileSchema);
