/**
 * Zod schemas shared by forms (client-side feedback) and API handlers
 * (authoritative, server-side). The server always re-validates.
 */
import { z } from "zod";
import { MOBILE_MONEY_PROVIDERS, normalizeAccount, normalizePhone } from "./identifiers";

export const CATEGORY_CODE = z.string().regex(/^T\d{2}$/);
export const PAYMENT_METHODS = ["zaad", "edahab", "evcplus", "bank", "cash", "crypto", "other", "none"] as const;
export const CURRENCIES = ["USD", "SLS", "SOS", "ETB", "KES", "EUR", "GBP", "AED"] as const;
export const CONSENT_VERSION = "2026-11-30";

// Strip control characters (except newline/tab) from free text.
const cleanText = (min: number, max: number) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim())
    .pipe(z.string().min(min).max(max));

const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .transform((s) => (s ? s.replace(/[\u0000-\u001F\u007F]/g, " ").trim() : undefined))
    .pipe(z.string().max(max).optional());

export const phoneField = z
  .string()
  .max(32)
  .transform((s, ctx) => {
    const n = normalizePhone(s);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "invalid_phone" });
      return z.NEVER;
    }
    return n;
  });

export const accountField = z
  .object({ provider: z.enum(MOBILE_MONEY_PROVIDERS), number: z.string().max(40) })
  .transform((a, ctx) => {
    const n = normalizeAccount(a.provider, a.number);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "invalid_account", path: ["number"] });
      return z.NEVER;
    }
    return { provider: a.provider, number: n };
  });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const reportInput = z
  .object({
    categoryCode: CATEGORY_CODE.optional(),
    description: cleanText(20, 5000),
    incidentDate: isoDate.optional(),
    incidentTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .optional(),
    amountLost: z.coerce.number().min(0).max(99_999_999).optional(),
    currency: z.enum(CURRENCIES).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).default("none"),
    phoneNumbers: z.array(phoneField).max(5).default([]),
    accounts: z.array(accountField).max(5).default([]),
    reporterName: optionalText(120),
    reporterContact: optionalText(120),
    consent: z.literal(true),
    // Honeypot: real users never see or fill this field.
    website: z.string().max(0).optional(),
  })
  .refine((r) => !r.incidentDate || new Date(`${r.incidentDate}T00:00:00Z`).getTime() <= Date.now() + 86_400_000, {
    message: "future_date",
    path: ["incidentDate"],
  })
  .refine((r) => r.amountLost === undefined || r.currency !== undefined, { message: "currency_required", path: ["currency"] });
export type ReportInput = z.infer<typeof reportInput>;

export const phoneLookupInput = z.object({ phone: phoneField });
export const accountLookupInput = z.object({ account: accountField });
export const messageCheckInput = z.object({ message: cleanText(5, 2000) });

export const trackInput = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SLSS-\d{4}-[A-HJ-NP-Z2-9]{6}$/),
  pin: z.string().regex(/^\d{6}$/),
});
export const citizenMessageInput = trackInput.extend({ message: cleanText(1, 3000) });

// ---------------------------------------------------------------- staff
export const loginInput = z.object({
  staffId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,32}$/),
  password: z.string().min(1).max(128),
});
export const mfaInput = z.object({ code: z.string().regex(/^\d{6}$/) });
export const passwordChangeInput = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
});

export const uuid = z.string().uuid();

export const triageInput = z.object({
  action: z.enum(["create_case", "link_case", "mark_duplicate", "reject"]),
  categoryCode: CATEGORY_CODE.optional(),
  caseId: uuid.optional(),
  duplicateOf: uuid.optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  reason: optionalText(500),
});

export const CASE_STATUSES = ["new", "assigned", "investigating", "awaiting_info", "referred", "closed"] as const;
export const caseUpdateInput = z
  .object({
    status: z.enum(CASE_STATUSES).optional(),
    priority: z.enum(["low", "medium", "high", "critical"]).optional(),
    categoryCode: CATEGORY_CODE.optional(),
    secondaryCodes: z.array(CATEGORY_CODE).max(2).optional(),
    reason: optionalText(500),
  })
  .refine((v) => v.status !== "closed" || (v.reason && v.reason.length >= 5), { message: "reason_required", path: ["reason"] });

export const assignInput = z.object({
  userId: uuid,
  role: z.enum(["lead", "support"]).default("support"),
  remove: z.boolean().default(false),
});
export const noteInput = z.object({ body: cleanText(1, 10000) });
export const duplicateReviewInput = z.object({ relatedReportId: uuid, decision: z.enum(["confirmed", "rejected"]) });

export const referralInput = z.object({
  targetInstitution: cleanText(2, 160),
  purpose: cleanText(10, 4000),
  legalBasis: cleanText(3, 1000),
});
export const referralDecisionInput = z.object({ decision: z.enum(["approve", "reject"]) });

export const alertInput = z.object({
  titleSo: cleanText(3, 160),
  titleEn: cleanText(3, 160),
  summarySo: cleanText(3, 400),
  summaryEn: cleanText(3, 400),
  bodySo: cleanText(3, 8000),
  bodyEn: cleanText(3, 8000),
  adviceSo: cleanText(0, 2000).default(""),
  adviceEn: cleanText(0, 2000).default(""),
  categoryCode: CATEGORY_CODE.optional(),
  severity: z.enum(["info", "warning", "critical"]).default("warning"),
});
export const alertActionInput = z.object({ action: z.enum(["submit", "approve", "retract"]) });

export const identifierStatusInput = z.object({
  kind: z.enum(["phone", "account"]),
  id: uuid,
  status: z.enum(["none", "reported", "under_review", "verified_alert"]),
  noteSo: optionalText(400),
  noteEn: optionalText(400),
});

export const userCreateInput = z.object({
  staffId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,32}$/),
  fullName: cleanText(2, 120),
  email: z.string().email().max(200).optional(),
  roles: z.array(z.enum(["investigator", "supervisor", "analyst", "admin", "auditor", "vault_investigator"])).min(1),
});
export const userUpdateInput = z.object({
  action: z.enum(["lock", "unlock", "disable", "reset_mfa", "set_roles", "revoke_sessions"]),
  roles: z.array(z.enum(["investigator", "supervisor", "analyst", "admin", "auditor", "vault_investigator"])).optional(),
});

export const categoryUpdateInput = z.object({
  isActive: z.boolean().optional(),
  addKeyword: z.string().trim().toLowerCase().min(2).max(60).optional(),
  removeKeyword: z.string().trim().toLowerCase().min(2).max(60).optional(),
});

export const settingUpdateInput = z.object({
  key: z.enum([
    "report.max_files",
    "report.max_file_mb",
    "session.idle_minutes",
    "session.absolute_hours",
    "lookup.hourly_limit",
    "maintenance.public_banner",
  ]),
  value: z.union([z.number().int().min(0).max(1000), z.string().max(300)]),
});
