import mongoose, { Schema, type Document, type Model } from "mongoose";
import { getNextSequence } from "../counter";

export const userRoleEnum = ["USER", "ADMIN"] as const;
export type UserRole = (typeof userRoleEnum)[number];

export interface User {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  isBlocked: boolean;
  blockedAt: Date | null;
  blockedReason: string | null;
  isEmailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export type InsertUser = Omit<User, "id" | "createdAt" | "updatedAt" | "lastLoginAt"> & {
  lastLoginAt?: Date | null;
};

export interface UserDocument extends Omit<User, "id">, Document {
  id: number;
}

const userSchema = new Schema<UserDocument>(
  {
    id: { type: Number, unique: true, index: true },
    fullName: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: userRoleEnum, default: "USER", required: true },
    isActive: { type: Boolean, default: true, required: true },
    isBlocked: { type: Boolean, default: false, required: true },
    blockedAt: { type: Date, default: null },
    blockedReason: { type: String, default: null },
    isEmailVerified: { type: Boolean, default: false, required: true },
    lastLoginAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

userSchema.pre("validate", async function () {
  if (this.isNew && (this.id === undefined || this.id === null)) {
    this.id = await getNextSequence("users");
  }
});

export const UserModel: Model<UserDocument> =
  (mongoose.models.User as Model<UserDocument>) ||
  mongoose.model<UserDocument>("User", userSchema);
