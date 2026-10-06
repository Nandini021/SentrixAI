import mongoose, { Schema, type Document, type Model } from "mongoose";
import { getNextSequence } from "../counter";

export const authTokenKinds = ["EMAIL_VERIFICATION", "PASSWORD_RESET"] as const;
export type AuthTokenKind = (typeof authTokenKinds)[number];

export interface AuthToken {
  id: number;
  userId: number;
  kind: AuthTokenKind;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
}

export type InsertAuthToken = Omit<AuthToken, "id" | "createdAt"> & {
  createdAt?: Date;
  consumedAt?: Date | null;
};

export interface AuthTokenDocument extends Omit<AuthToken, "id">, Document {
  id: number;
}

const authTokenSchema = new Schema<AuthTokenDocument>(
  {
    id: { type: Number, unique: true, index: true },
    userId: { type: Number, required: true, index: true },
    kind: { type: String, enum: authTokenKinds, required: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    consumedAt: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

authTokenSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("auth_tokens");
  }
});

export const AuthTokenModel: Model<AuthTokenDocument> =
  (mongoose.models.AuthToken as Model<AuthTokenDocument>) ||
  mongoose.model<AuthTokenDocument>("AuthToken", authTokenSchema);
