/**
 * Drizzle table definitions. The SQL migrations in /migrations are the source
 * of truth (constraints, triggers, grants); these mirror them for typed queries.
 */
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  bigserial,
  timestamp,
  numeric,
  char,
  jsonb,
  date,
  primaryKey,
  serial,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const userStatus = pgEnum("user_status", ["active", "locked", "disabled"]);
export const sensitivityLevel = pgEnum("sensitivity_level", ["standard", "restricted", "sensitive"]);
export const reportStatus = pgEnum("report_status", ["received", "triaged", "linked", "duplicate", "rejected"]);
export const caseStatus = pgEnum("case_status", ["new", "assigned", "investigating", "awaiting_info", "referred", "closed"]);
export const casePriority = pgEnum("case_priority", ["low", "medium", "high", "critical"]);
export const assignmentRole = pgEnum("assignment_role", ["lead", "support"]);
export const paymentMethod = pgEnum("payment_method", ["zaad", "edahab", "evcplus", "bank", "cash", "crypto", "other", "none"]);
export const scanStatus = pgEnum("scan_status", ["pending", "clean", "infected", "error", "not_configured"]);
export const custodyAction = pgEnum("custody_action", [
  "received",
  "scanned",
  "viewed",
  "downloaded",
  "linked",
  "transferred",
  "exported",
  "deleted",
]);
export const publicStatus = pgEnum("public_status", ["none", "reported", "under_review", "verified_alert"]);
export const alertStatus = pgEnum("alert_status", ["draft", "pending_approval", "published", "retracted"]);
export const alertSeverity = pgEnum("alert_severity", ["info", "warning", "critical"]);
export const referralStatus = pgEnum("referral_status", [
  "draft",
  "pending_approval",
  "approved",
  "sent",
  "responded",
  "closed",
  "rejected",
]);
export const duplicateStatus = pgEnum("duplicate_status", ["suggested", "confirmed", "rejected"]);
export const securitySeverity = pgEnum("security_severity", ["low", "medium", "high", "critical"]);

export const agencies = pgTable("agencies", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  staffId: text("staff_id").notNull(),
  fullName: text("full_name").notNull(),
  email: text("email"),
  agencyId: uuid("agency_id"),
  passwordHash: text("password_hash").notNull(),
  status: userStatus("status").notNull().default("active"),
  mfaSecretEnc: text("mfa_secret_enc"),
  mfaEnabled: boolean("mfa_enabled").notNull().default(false),
  mfaLastStep: bigint("mfa_last_step", { mode: "number" }),
  mfaEnrolUntil: ts("mfa_enrol_until"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: ts("locked_until"),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  passwordChangedAt: ts("password_changed_at").notNull().defaultNow(),
  lastLoginAt: ts("last_login_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const roles = pgTable("roles", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  privileged: boolean("privileged").notNull().default(true),
});

export const permissions = pgTable("permissions", {
  code: text("code").primaryKey(),
  description: text("description").notNull(),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleCode: text("role_code").notNull(),
    permissionCode: text("permission_code").notNull(),
  },
  (t) => [primaryKey({ columns: [t.roleCode, t.permissionCode] })],
);

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id").notNull(),
    roleCode: text("role_code").notNull(),
    grantedBy: uuid("granted_by"),
    grantedAt: ts("granted_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleCode] })],
);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull(),
  mfaVerified: boolean("mfa_verified").notNull().default(false),
  csrfToken: text("csrf_token").notNull(),
  ipHash: text("ip_hash"),
  userAgent: text("user_agent"),
  createdAt: ts("created_at").notNull().defaultNow(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
  revokedAt: ts("revoked_at"),
});

export const scamFamilies = pgTable("scam_families", {
  code: char("code", { length: 2 }).primaryKey(),
  nameSo: text("name_so").notNull(),
  nameEn: text("name_en").notNull(),
  sensitive: boolean("sensitive").notNull().default(false),
});

export const scamCategories = pgTable("scam_categories", {
  code: char("code", { length: 3 }).primaryKey(),
  family: char("family", { length: 2 }).notNull(),
  nameSo: text("name_so").notNull(),
  nameEn: text("name_en").notNull(),
  definitionSo: text("definition_so").notNull(),
  definitionEn: text("definition_en").notNull(),
  criteriaSo: text("criteria_so").notNull(),
  criteriaEn: text("criteria_en").notNull(),
  weight: numeric("weight").notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const scamExamples = pgTable("scam_examples", {
  id: serial("id").primaryKey(),
  code: char("code", { length: 3 }).notNull(),
  textSo: text("text_so").notNull(),
  textEn: text("text_en").notNull(),
});

export const scamKeywords = pgTable(
  "scam_keywords",
  {
    code: char("code", { length: 3 }).notNull(),
    keyword: text("keyword").notNull(),
  },
  (t) => [primaryKey({ columns: [t.code, t.keyword] })],
);

export const phoneNumbers = pgTable("phone_numbers", {
  id: uuid("id").primaryKey().defaultRandom(),
  e164: text("e164").notNull(),
  publicStatus: publicStatus("public_status").notNull().default("none"),
  publicNoteSo: text("public_note_so"),
  publicNoteEn: text("public_note_en"),
  publicUpdatedAt: ts("public_updated_at"),
  publicUpdatedBy: uuid("public_updated_by"),
  firstReportedAt: ts("first_reported_at").notNull().defaultNow(),
  lastReportedAt: ts("last_reported_at").notNull().defaultNow(),
});

export const mobileMoneyAccounts = pgTable("mobile_money_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: paymentMethod("provider").notNull(),
  accountNumber: text("account_number").notNull(),
  publicStatus: publicStatus("public_status").notNull().default("none"),
  publicNoteSo: text("public_note_so"),
  publicNoteEn: text("public_note_en"),
  publicUpdatedAt: ts("public_updated_at"),
  publicUpdatedBy: uuid("public_updated_by"),
  firstReportedAt: ts("first_reported_at").notNull().defaultNow(),
  lastReportedAt: ts("last_reported_at").notNull().defaultNow(),
});

export const cases = pgTable("cases", {
  id: uuid("id").primaryKey().defaultRandom(),
  caseNumber: text("case_number").notNull(),
  title: text("title").notNull(),
  status: caseStatus("status").notNull().default("new"),
  priority: casePriority("priority").notNull().default("medium"),
  sensitivity: sensitivityLevel("sensitivity").notNull().default("standard"),
  categoryCode: char("category_code", { length: 3 }),
  secondaryCodes: char("secondary_codes", { length: 3 }).array().notNull().default([]),
  closedReason: text("closed_reason"),
  createdBy: uuid("created_by"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const caseAssignments = pgTable("case_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  caseId: uuid("case_id").notNull(),
  userId: uuid("user_id").notNull(),
  role: assignmentRole("role").notNull().default("support"),
  assignedBy: uuid("assigned_by").notNull(),
  assignedAt: ts("assigned_at").notNull().defaultNow(),
  unassignedAt: ts("unassigned_at"),
});

export const caseStatusHistory = pgTable("case_status_history", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  caseId: uuid("case_id").notNull(),
  fromStatus: caseStatus("from_status"),
  toStatus: caseStatus("to_status").notNull(),
  reason: text("reason"),
  changedBy: uuid("changed_by").notNull(),
  changedAt: ts("changed_at").notNull().defaultNow(),
});

export const internalNotes = pgTable("internal_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  caseId: uuid("case_id").notNull(),
  authorId: uuid("author_id").notNull(),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference").notNull(),
  trackingPinHash: text("tracking_pin_hash").notNull(),
  categoryCode: char("category_code", { length: 3 }),
  suggestedCode: char("suggested_code", { length: 3 }),
  description: text("description").notNull(),
  incidentAt: ts("incident_at"),
  incidentPrecision: text("incident_precision").notNull().default("day"),
  amountLost: numeric("amount_lost"),
  currency: char("currency", { length: 3 }),
  paymentMethod: paymentMethod("payment_method").notNull().default("none"),
  reporterNameEnc: text("reporter_name_enc"),
  reporterContactEnc: text("reporter_contact_enc"),
  consentVersion: text("consent_version").notNull(),
  consentAt: ts("consent_at").notNull(),
  sensitivity: sensitivityLevel("sensitivity").notNull().default("standard"),
  status: reportStatus("status").notNull().default("received"),
  caseId: uuid("case_id"),
  triagedBy: uuid("triaged_by"),
  triagedAt: ts("triaged_at"),
  ipHash: text("ip_hash"),
  retentionUntil: date("retention_until"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const reportPhoneNumbers = pgTable(
  "report_phone_numbers",
  {
    reportId: uuid("report_id").notNull(),
    phoneNumberId: uuid("phone_number_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.phoneNumberId] })],
);

export const reportAccounts = pgTable(
  "report_accounts",
  {
    reportId: uuid("report_id").notNull(),
    accountId: uuid("account_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.accountId] })],
);

export const duplicateLinks = pgTable(
  "duplicate_links",
  {
    reportId: uuid("report_id").notNull(),
    relatedReportId: uuid("related_report_id").notNull(),
    score: numeric("score").notNull(),
    reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
    status: duplicateStatus("status").notNull().default("suggested"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: ts("reviewed_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.relatedReportId] })],
);

export const citizenMessages = pgTable("citizen_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  reportId: uuid("report_id").notNull(),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const evidence = pgTable("evidence", {
  id: uuid("id").primaryKey().defaultRandom(),
  reportId: uuid("report_id"),
  caseId: uuid("case_id"),
  storageKey: text("storage_key").notNull(),
  originalNameEnc: text("original_name_enc"),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  sha256: char("sha256", { length: 64 }).notNull(),
  storedSha256: char("stored_sha256", { length: 64 }).notNull(),
  sanitized: boolean("sanitized").notNull().default(false),
  scanStatus: scanStatus("scan_status").notNull().default("pending"),
  scanDetail: text("scan_detail"),
  sensitivity: sensitivityLevel("sensitivity").notNull().default("standard"),
  uploadedAt: ts("uploaded_at").notNull().defaultNow(),
  deletedAt: ts("deleted_at"),
});

export const evidenceCustody = pgTable("evidence_custody", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  evidenceId: uuid("evidence_id").notNull(),
  action: custodyAction("action").notNull(),
  actorId: uuid("actor_id"),
  at: ts("at").notNull().defaultNow(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  prevHash: char("prev_hash", { length: 64 }),
  hash: char("hash", { length: 64 }).notNull().default(""),
});

export const alerts = pgTable("alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull(),
  titleSo: text("title_so").notNull(),
  titleEn: text("title_en").notNull(),
  summarySo: text("summary_so").notNull(),
  summaryEn: text("summary_en").notNull(),
  bodySo: text("body_so").notNull(),
  bodyEn: text("body_en").notNull(),
  adviceSo: text("advice_so").notNull().default(""),
  adviceEn: text("advice_en").notNull().default(""),
  categoryCode: char("category_code", { length: 3 }),
  severity: alertSeverity("severity").notNull().default("warning"),
  status: alertStatus("status").notNull().default("draft"),
  createdBy: uuid("created_by").notNull(),
  approvedBy: uuid("approved_by"),
  publishedAt: ts("published_at"),
  retractedAt: ts("retracted_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const referrals = pgTable("referrals", {
  id: uuid("id").primaryKey().defaultRandom(),
  caseId: uuid("case_id").notNull(),
  targetInstitution: text("target_institution").notNull(),
  purpose: text("purpose").notNull(),
  legalBasis: text("legal_basis").notNull(),
  status: referralStatus("status").notNull().default("pending_approval"),
  requestedBy: uuid("requested_by").notNull(),
  approvedBy: uuid("approved_by"),
  approvedAt: ts("approved_at"),
  sentAt: ts("sent_at"),
  responseSummary: text("response_summary"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  link: text("link"),
  readAt: ts("read_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const lookupQueries = pgTable("lookup_queries", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  kind: text("kind").notNull(),
  valueHash: text("value_hash").notNull(),
  ipHash: text("ip_hash"),
  result: publicStatus("result"),
  at: ts("at").notNull().defaultNow(),
});

export const securityEvents = pgTable("security_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  at: ts("at").notNull().defaultNow(),
  kind: text("kind").notNull(),
  severity: securitySeverity("severity").notNull().default("low"),
  userId: uuid("user_id"),
  ipHash: text("ip_hash"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
});

export const systemSettings = pgTable("system_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  at: ts("at").notNull().defaultNow(),
  actorId: uuid("actor_id"),
  actorType: text("actor_type").notNull(),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  ipHash: text("ip_hash"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  prevHash: char("prev_hash", { length: 64 }),
  hash: char("hash", { length: 64 }).notNull().default(""),
});
