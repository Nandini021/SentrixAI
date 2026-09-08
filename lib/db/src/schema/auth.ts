import { createInsertSchema } from "drizzle-zod";
import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const authTokenKinds = ["EMAIL_VERIFICATION", "PASSWORD_RESET"] as const;

export const authTokensTable = pgTable(
  "auth_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: authTokenKinds }).notNull(),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("auth_tokens_hash_unique").on(table.tokenHash)],
);

export const insertAuthTokenSchema = createInsertSchema(authTokensTable).omit({ id: true, createdAt: true });
export type InsertAuthToken = z.infer<typeof insertAuthTokenSchema>;
export type AuthToken = typeof authTokensTable.$inferSelect;

export const loginAuditEventsTable = pgTable("login_audit_events", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull(),
  ipAddress: text("ip_address"),
  deviceIdentifier: text("device_identifier"),
  userAgent: text("user_agent"),
  success: text("success").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLoginAuditEventSchema = createInsertSchema(loginAuditEventsTable).omit({ id: true, createdAt: true });
export type InsertLoginAuditEvent = z.infer<typeof insertLoginAuditEventSchema>;
export type LoginAuditEvent = typeof loginAuditEventsTable.$inferSelect;