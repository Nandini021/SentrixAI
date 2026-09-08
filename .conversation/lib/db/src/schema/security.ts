import { createInsertSchema } from "drizzle-zod";
import { boolean, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const alertSeverities = ["Critical", "High", "Medium", "Low"] as const;
export const alertStatuses = ["New", "Acknowledged", "Escalated", "Resolved"] as const;
export const incidentStatuses = ["Open", "Investigating", "Resolved"] as const;
export const riskLevels = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const accessDecisions = ["ALLOW", "ALLOW_MONITOR", "RESTRICT", "DENY"] as const;
export const securityBlockTypes = ["USER", "IP"] as const;

export const securityAlertsTable = pgTable(
  "security_alerts",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    severity: text("severity", { enum: alertSeverities }).notNull(),
    source: text("source").notNull(),
    user: text("user").notNull(),
    ip: text("ip").notNull(),
    time: text("time").notNull(),
    status: text("status", { enum: alertStatuses }).notNull(),
    explanation: text("explanation").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("security_alerts_id_unique").on(table.id)],
);

export const insertSecurityAlertSchema = createInsertSchema(securityAlertsTable).omit({ createdAt: true, updatedAt: true });
export type InsertSecurityAlert = z.infer<typeof insertSecurityAlertSchema>;
export type SecurityAlert = typeof securityAlertsTable.$inferSelect;

export const securityIncidentsTable = pgTable("security_incidents", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  severity: text("severity", { enum: alertSeverities }).notNull(),
  status: text("status", { enum: incidentStatuses }).notNull(),
  assignee: text("assignee").notNull(),
  createdAt: text("created_at").notNull(),
  explanation: text("explanation").notNull(),
});

export const insertSecurityIncidentSchema = createInsertSchema(securityIncidentsTable);
export type InsertSecurityIncident = z.infer<typeof insertSecurityIncidentSchema>;
export type SecurityIncident = typeof securityIncidentsTable.$inferSelect;

export const auditBlocksTable = pgTable("audit_blocks", {
  index: integer("index").primaryKey(),
  eventType: text("event_type").notNull().default("legacy"),
  actorUserId: integer("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  eventData: jsonb("event_data").$type<Record<string, unknown>>().notNull().default({}),
  currentHash: text("current_hash").notNull().default(""),
  event: text("event").notNull(),
  actor: text("actor").notNull(),
  timestamp: text("timestamp").notNull(),
  previousHash: text("previous_hash").notNull(),
  hash: text("hash").notNull(),
  verified: boolean("verified").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdByUserId: integer("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
});

export const insertAuditBlockSchema = createInsertSchema(auditBlocksTable).omit({ createdAt: true });
export type InsertAuditBlock = z.infer<typeof insertAuditBlockSchema>;
export type AuditBlock = typeof auditBlocksTable.$inferSelect;

export const riskEvaluationsTable = pgTable("risk_evaluations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "set null" }),
  sessionId: integer("session_id"),
  deviceIdentifier: text("device_identifier").notNull(),
  ipAddress: text("ip_address").notNull(),
  riskScore: integer("risk_score").notNull(),
  riskLevel: text("risk_level", { enum: riskLevels }).notNull(),
  accessDecision: text("access_decision", { enum: accessDecisions }).notNull(),
  riskFactors: text("risk_factors").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRiskEvaluationSchema = createInsertSchema(riskEvaluationsTable).omit({ id: true, createdAt: true });
export type InsertRiskEvaluation = z.infer<typeof insertRiskEvaluationSchema>;
export type RiskEvaluation = typeof riskEvaluationsTable.$inferSelect;

export const securityBlocksTable = pgTable("security_blocks", {
  id: serial("id").primaryKey(),
  blockType: text("block_type", { enum: securityBlockTypes }).notNull(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
  ipAddress: text("ip_address"),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdByUserId: integer("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const insertSecurityBlockSchema = createInsertSchema(securityBlocksTable).omit({ id: true, createdAt: true });
export type InsertSecurityBlock = z.infer<typeof insertSecurityBlockSchema>;
export type SecurityBlock = typeof securityBlocksTable.$inferSelect;