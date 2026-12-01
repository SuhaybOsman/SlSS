import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "../db/client";
import { can, canAccessCase, requirePermission } from "../auth/rbac";
import type { Actor } from "../auth/session";
import { AppError, hiddenForbidden } from "../http/errors";
import { decryptField } from "../security/crypto";
import { evidenceStore } from "../storage/evidence-store";
import { env } from "../env";
import { audit, type Tx } from "./audit";
import type { z } from "zod";
import type { assignInput, caseUpdateInput, triageInput, referralInput, identifierStatusInput } from "@/lib/validation";

// ---------------------------------------------------------------- helpers
async function isAssigned(caseId: string, userId: string, tx?: Tx): Promise<boolean> {
  const rows = await (tx ?? db())
    .select({ id: schema.caseAssignments.id })
    .from(schema.caseAssignments)
    .where(
      and(
        eq(schema.caseAssignments.caseId, caseId),
        eq(schema.caseAssignments.userId, userId),
        isNull(schema.caseAssignments.unassignedAt),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Loads a case only if the actor may see it; otherwise behaves as if it does not exist. */
export async function loadCaseForActor(actor: Actor, caseId: string, tx?: Tx) {
  const [c] = await (tx ?? db()).select().from(schema.cases).where(eq(schema.cases.id, caseId)).limit(1);
  if (!c) throw hiddenForbidden();
  if (!canAccessCase(actor, c, await isAssigned(caseId, actor.userId, tx))) {
    await audit({ actorId: actor.userId, action: "case.access_denied", targetType: "case", targetId: caseId }, tx);
    throw hiddenForbidden();
  }
  return c;
}

function canSeeSensitiveReports(actor: Actor) {
  return can(actor, "case.read.sensitive");
}

async function loadReportForActor(actor: Actor, reportId: string) {
  requirePermission(actor, "report.read");
  const [r] = await db().select().from(schema.reports).where(eq(schema.reports.id, reportId)).limit(1);
  if (!r) throw hiddenForbidden();
  if (r.sensitivity === "sensitive" && !canSeeSensitiveReports(actor)) throw hiddenForbidden();
  // Reports already linked to a case follow the case's access rules.
  if (r.caseId) await loadCaseForActor(actor, r.caseId);
  return r;
}

const nextCaseNumber = async (tx: Tx) => {
  const r = await tx.execute<{ n: string }>(sql`SELECT nextval('case_number_seq') AS n`);
  return `CID-${new Date().getUTCFullYear()}-${String(r.rows[0]!.n).padStart(5, "0")}`;
};

// ---------------------------------------------------------------- report queue
export async function listReportQueue(actor: Actor, opts: { status?: string; q?: string } = {}) {
  requirePermission(actor, "report.read");
  const statuses =
    opts.status && ["received", "triaged", "linked", "duplicate", "rejected"].includes(opts.status)
      ? [opts.status]
      : ["received"];
  const q = opts.q?.trim().slice(0, 60);
  const res = await db().execute<{
    id: string;
    reference: string;
    created_at: string;
    category_code: string | null;
    suggested_code: string | null;
    payment_method: string;
    amount_lost: string | null;
    currency: string | null;
    sensitivity: string;
    status: string;
    evidence_count: number;
    duplicate_count: number;
    excerpt: string;
  }>(sql`
    SELECT r.id, r.reference, r.created_at, r.category_code, r.suggested_code, r.payment_method, r.amount_lost, r.currency,
           r.sensitivity, r.status, left(r.description, 140) AS excerpt,
           (SELECT count(*)::int FROM evidence e WHERE e.report_id = r.id) AS evidence_count,
           (SELECT count(*)::int FROM duplicate_links d WHERE d.report_id = r.id AND d.status = 'suggested') AS duplicate_count
    FROM reports r
    WHERE r.status::text = ANY(${sql.param(statuses)}::text[])
      AND (${canSeeSensitiveReports(actor)} OR r.sensitivity <> 'sensitive')
      AND (r.case_id IS NULL OR ${can(actor, "case.read.all")} OR EXISTS (
            SELECT 1 FROM case_assignments a WHERE a.case_id = r.case_id AND a.user_id = ${actor.userId} AND a.unassigned_at IS NULL))
      AND (${q ?? null}::text IS NULL OR r.reference ILIKE '%' || ${q ?? ""} || '%' OR r.description ILIKE '%' || ${q ?? ""} || '%'
           OR EXISTS (SELECT 1 FROM report_phone_numbers rp JOIN phone_numbers p ON p.id = rp.phone_number_id
                      WHERE rp.report_id = r.id AND p.e164 LIKE '%' || ${q ?? ""} || '%'))
    ORDER BY (r.sensitivity = 'sensitive') DESC, r.created_at ASC
    LIMIT 200`);
  return res.rows;
}

export async function getReport(actor: Actor, reportId: string) {
  const r = await loadReportForActor(actor, reportId);
  const phones = await db()
    .select({ id: schema.phoneNumbers.id, e164: schema.phoneNumbers.e164, publicStatus: schema.phoneNumbers.publicStatus })
    .from(schema.reportPhoneNumbers)
    .innerJoin(schema.phoneNumbers, eq(schema.phoneNumbers.id, schema.reportPhoneNumbers.phoneNumberId))
    .where(eq(schema.reportPhoneNumbers.reportId, r.id));
  const accounts = await db()
    .select({
      id: schema.mobileMoneyAccounts.id,
      provider: schema.mobileMoneyAccounts.provider,
      number: schema.mobileMoneyAccounts.accountNumber,
      publicStatus: schema.mobileMoneyAccounts.publicStatus,
    })
    .from(schema.reportAccounts)
    .innerJoin(schema.mobileMoneyAccounts, eq(schema.mobileMoneyAccounts.id, schema.reportAccounts.accountId))
    .where(eq(schema.reportAccounts.reportId, r.id));
  const files = await db()
    .select({
      id: schema.evidence.id,
      mimeType: schema.evidence.mimeType,
      sizeBytes: schema.evidence.sizeBytes,
      sha256: schema.evidence.sha256,
      scanStatus: schema.evidence.scanStatus,
      sanitized: schema.evidence.sanitized,
      uploadedAt: schema.evidence.uploadedAt,
    })
    .from(schema.evidence)
    .where(and(eq(schema.evidence.reportId, r.id), isNull(schema.evidence.deletedAt)));
  const duplicates = await db().execute<{
    related_report_id: string;
    reference: string;
    score: string;
    reasons: string[];
    status: string;
    case_id: string | null;
  }>(sql`
    SELECT d.related_report_id, o.reference, d.score, d.reasons, d.status, o.case_id
    FROM duplicate_links d JOIN reports o ON o.id = d.related_report_id
    WHERE d.report_id = ${r.id} AND (${canSeeSensitiveReports(actor)} OR o.sensitivity <> 'sensitive')
    ORDER BY d.score DESC LIMIT 20`);
  const messages = await db()
    .select()
    .from(schema.citizenMessages)
    .where(eq(schema.citizenMessages.reportId, r.id))
    .orderBy(asc(schema.citizenMessages.createdAt));
  await audit({ actorId: actor.userId, action: "report.view", targetType: "report", targetId: r.id });
  return {
    id: r.id,
    reference: r.reference,
    status: r.status,
    sensitivity: r.sensitivity,
    categoryCode: r.categoryCode,
    suggestedCode: r.suggestedCode,
    description: r.description,
    incidentAt: r.incidentAt,
    incidentPrecision: r.incidentPrecision,
    amountLost: r.amountLost,
    currency: r.currency,
    paymentMethod: r.paymentMethod,
    reporterName: r.reporterNameEnc ? decryptField(r.reporterNameEnc, "reporter_name") : null,
    reporterContact: r.reporterContactEnc ? decryptField(r.reporterContactEnc, "reporter_contact") : null,
    caseId: r.caseId,
    createdAt: r.createdAt,
    phones,
    accounts,
    files,
    duplicates: duplicates.rows,
    messages,
  };
}

export async function triageReport(actor: Actor, reportId: string, input: z.infer<typeof triageInput>) {
  requirePermission(actor, "report.triage");
  const r = await loadReportForActor(actor, reportId);
  if (r.status !== "received" && r.status !== "triaged") throw new AppError("conflict", "This report has already been processed");

  return db().transaction(async (tx) => {
    const base = { triagedBy: actor.userId, triagedAt: new Date() };
    if (input.action === "create_case") {
      requirePermission(actor, "case.create");
      const code = input.categoryCode ?? r.categoryCode ?? r.suggestedCode ?? null;
      let sensitivity = r.sensitivity;
      let catName = "Unclassified report";
      if (code) {
        const res = await tx.execute<{ name_en: string; sensitive: boolean }>(sql`
          SELECT c.name_en, f.sensitive FROM scam_categories c JOIN scam_families f ON f.code = c.family WHERE c.code = ${code}`);
        if (!res.rows[0]) throw new AppError("validation_failed", "Unknown category");
        catName = res.rows[0].name_en;
        if (res.rows[0].sensitive) sensitivity = "sensitive";
      }
      const [c] = await tx
        .insert(schema.cases)
        .values({
          caseNumber: await nextCaseNumber(tx),
          title: `${catName} — ${r.reference}`,
          priority: input.priority ?? (sensitivity === "sensitive" ? "high" : "medium"),
          sensitivity,
          categoryCode: code,
          createdBy: actor.userId,
        })
        .returning();
      await tx
        .insert(schema.caseStatusHistory)
        .values({ caseId: c!.id, toStatus: "new", changedBy: actor.userId, reason: "Created from report" });
      // The creator is assigned as lead so they keep access to what they created.
      await tx
        .insert(schema.caseAssignments)
        .values({ caseId: c!.id, userId: actor.userId, role: "lead", assignedBy: actor.userId });
      await tx
        .update(schema.reports)
        .set({ ...base, status: "linked", caseId: c!.id, sensitivity })
        .where(eq(schema.reports.id, r.id));
      await tx.update(schema.evidence).set({ caseId: c!.id, sensitivity }).where(eq(schema.evidence.reportId, r.id));
      await audit(
        {
          actorId: actor.userId,
          action: "case.created",
          targetType: "case",
          targetId: c!.id,
          details: { fromReport: r.id, categoryCode: code },
        },
        tx,
      );
      return { caseId: c!.id };
    }
    if (input.action === "link_case") {
      if (!input.caseId) throw new AppError("validation_failed", "caseId is required");
      const c = await loadCaseForActor(actor, input.caseId, tx);
      if (c.status === "closed") throw new AppError("conflict", "Case is closed");
      const sensitivity = r.sensitivity === "sensitive" || c.sensitivity === "sensitive" ? "sensitive" : c.sensitivity;
      await tx
        .update(schema.reports)
        .set({ ...base, status: "linked", caseId: c.id, sensitivity })
        .where(eq(schema.reports.id, r.id));
      await tx.update(schema.evidence).set({ caseId: c.id, sensitivity }).where(eq(schema.evidence.reportId, r.id));
      if (sensitivity !== c.sensitivity) await tx.update(schema.cases).set({ sensitivity }).where(eq(schema.cases.id, c.id));
      await audit(
        { actorId: actor.userId, action: "report.linked", targetType: "report", targetId: r.id, details: { caseId: c.id } },
        tx,
      );
      return { caseId: c.id };
    }
    if (input.action === "mark_duplicate") {
      if (!input.duplicateOf || input.duplicateOf === r.id) throw new AppError("validation_failed", "duplicateOf is required");
      const [orig] = await tx.select().from(schema.reports).where(eq(schema.reports.id, input.duplicateOf)).limit(1);
      if (!orig || (orig.sensitivity === "sensitive" && !canSeeSensitiveReports(actor))) throw hiddenForbidden();
      await tx
        .update(schema.reports)
        .set({ ...base, status: "duplicate", caseId: orig.caseId })
        .where(eq(schema.reports.id, r.id));
      await tx
        .insert(schema.duplicateLinks)
        .values({
          reportId: r.id,
          relatedReportId: orig.id,
          score: "1",
          reasons: ["officer_confirmed"],
          status: "confirmed",
          reviewedBy: actor.userId,
          reviewedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.duplicateLinks.reportId, schema.duplicateLinks.relatedReportId],
          set: { status: "confirmed", reviewedBy: actor.userId, reviewedAt: new Date() },
        });
      await audit(
        {
          actorId: actor.userId,
          action: "report.marked_duplicate",
          targetType: "report",
          targetId: r.id,
          details: { of: orig.id },
        },
        tx,
      );
      return { caseId: orig.caseId };
    }
    // reject
    if (!input.reason || input.reason.length < 5) throw new AppError("validation_failed", "A reason is required");
    await tx
      .update(schema.reports)
      .set({ ...base, status: "rejected" })
      .where(eq(schema.reports.id, r.id));
    await audit(
      {
        actorId: actor.userId,
        action: "report.rejected",
        targetType: "report",
        targetId: r.id,
        details: { reason: input.reason },
      },
      tx,
    );
    return { caseId: null };
  });
}

export async function reviewDuplicate(
  actor: Actor,
  reportId: string,
  relatedReportId: string,
  decision: "confirmed" | "rejected",
) {
  requirePermission(actor, "duplicate.review");
  await loadReportForActor(actor, reportId);
  const res = await db()
    .update(schema.duplicateLinks)
    .set({ status: decision, reviewedBy: actor.userId, reviewedAt: new Date() })
    .where(and(eq(schema.duplicateLinks.reportId, reportId), eq(schema.duplicateLinks.relatedReportId, relatedReportId)))
    .returning();
  if (!res.length) throw new AppError("not_found");
  await audit({
    actorId: actor.userId,
    action: "duplicate.reviewed",
    targetType: "report",
    targetId: reportId,
    details: { relatedReportId, decision },
  });
}

// ---------------------------------------------------------------- cases
export async function listCases(actor: Actor, opts: { status?: string; priority?: string; q?: string; mine?: boolean } = {}) {
  if (!can(actor, "case.read.assigned") && !can(actor, "case.read.all")) throw new AppError("forbidden");
  const all = can(actor, "case.read.all") && !opts.mine;
  const sens = can(actor, "case.read.sensitive");
  const q = opts.q?.trim().slice(0, 60) || null;
  const status = opts.status && /^[a-z_]{3,20}$/.test(opts.status) ? opts.status : null;
  const priority = opts.priority && /^[a-z]{3,10}$/.test(opts.priority) ? opts.priority : null;
  const res = await db().execute<{
    id: string;
    case_number: string;
    title: string;
    status: string;
    priority: string;
    sensitivity: string;
    category_code: string | null;
    updated_at: string;
    report_count: number;
    lead: string | null;
  }>(sql`
    SELECT c.id, c.case_number, c.title, c.status, c.priority, c.sensitivity, c.category_code, c.updated_at,
      (SELECT count(*)::int FROM reports r WHERE r.case_id = c.id) AS report_count,
      (SELECT u.full_name FROM case_assignments a JOIN users u ON u.id = a.user_id
        WHERE a.case_id = c.id AND a.role = 'lead' AND a.unassigned_at IS NULL LIMIT 1) AS lead
    FROM cases c
    WHERE (
      (${all} AND (c.sensitivity <> 'sensitive' OR ${sens}))
      OR EXISTS (SELECT 1 FROM case_assignments a WHERE a.case_id = c.id AND a.user_id = ${actor.userId} AND a.unassigned_at IS NULL
                 AND (c.sensitivity <> 'sensitive' OR ${sens}))
    )
    AND (${status}::text IS NULL OR c.status::text = ${status})
    AND (${priority}::text IS NULL OR c.priority::text = ${priority})
    AND (${q}::text IS NULL OR c.case_number ILIKE '%' || ${q} || '%' OR c.title ILIKE '%' || ${q} || '%')
    ORDER BY CASE c.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, c.updated_at DESC
    LIMIT 300`);
  return res.rows;
}

export async function getCase(actor: Actor, caseId: string) {
  const c = await loadCaseForActor(actor, caseId);
  const reports = await db()
    .select({
      id: schema.reports.id,
      reference: schema.reports.reference,
      description: schema.reports.description,
      amountLost: schema.reports.amountLost,
      currency: schema.reports.currency,
      paymentMethod: schema.reports.paymentMethod,
      createdAt: schema.reports.createdAt,
      status: schema.reports.status,
    })
    .from(schema.reports)
    .where(eq(schema.reports.caseId, c.id))
    .orderBy(asc(schema.reports.createdAt));
  const reportIds = reports.map((r) => r.id);
  const identifiers = reportIds.length
    ? (
        await db().execute<{
          kind: string;
          id: string;
          value: string;
          provider: string | null;
          public_status: string;
          reports: number;
        }>(sql`
        SELECT 'phone' AS kind, p.id, p.e164 AS value, NULL AS provider, p.public_status,
               (SELECT count(*)::int FROM report_phone_numbers x WHERE x.phone_number_id = p.id) AS reports
        FROM phone_numbers p WHERE p.id IN (SELECT phone_number_id FROM report_phone_numbers WHERE report_id = ANY(${sql.param(reportIds)}::uuid[]))
        UNION ALL
        SELECT 'account', m.id, m.account_number, m.provider::text, m.public_status,
               (SELECT count(*)::int FROM report_accounts x WHERE x.account_id = m.id)
        FROM mobile_money_accounts m WHERE m.id IN (SELECT account_id FROM report_accounts WHERE report_id = ANY(${sql.param(reportIds)}::uuid[]))`)
      ).rows
    : [];
  const files = await db()
    .select({
      id: schema.evidence.id,
      reportId: schema.evidence.reportId,
      mimeType: schema.evidence.mimeType,
      sizeBytes: schema.evidence.sizeBytes,
      sha256: schema.evidence.sha256,
      scanStatus: schema.evidence.scanStatus,
      sanitized: schema.evidence.sanitized,
      uploadedAt: schema.evidence.uploadedAt,
    })
    .from(schema.evidence)
    .where(and(eq(schema.evidence.caseId, c.id), isNull(schema.evidence.deletedAt)));
  const notes = await db()
    .select({
      id: schema.internalNotes.id,
      body: schema.internalNotes.body,
      createdAt: schema.internalNotes.createdAt,
      author: schema.users.fullName,
    })
    .from(schema.internalNotes)
    .innerJoin(schema.users, eq(schema.users.id, schema.internalNotes.authorId))
    .where(eq(schema.internalNotes.caseId, c.id))
    .orderBy(desc(schema.internalNotes.createdAt));
  const assignments = await db()
    .select({
      userId: schema.caseAssignments.userId,
      role: schema.caseAssignments.role,
      assignedAt: schema.caseAssignments.assignedAt,
      name: schema.users.fullName,
      staffId: schema.users.staffId,
    })
    .from(schema.caseAssignments)
    .innerJoin(schema.users, eq(schema.users.id, schema.caseAssignments.userId))
    .where(and(eq(schema.caseAssignments.caseId, c.id), isNull(schema.caseAssignments.unassignedAt)));
  const history = await db()
    .select({
      from: schema.caseStatusHistory.fromStatus,
      to: schema.caseStatusHistory.toStatus,
      reason: schema.caseStatusHistory.reason,
      at: schema.caseStatusHistory.changedAt,
      by: schema.users.fullName,
    })
    .from(schema.caseStatusHistory)
    .innerJoin(schema.users, eq(schema.users.id, schema.caseStatusHistory.changedBy))
    .where(eq(schema.caseStatusHistory.caseId, c.id))
    .orderBy(desc(schema.caseStatusHistory.changedAt));
  const referrals = await db()
    .select()
    .from(schema.referrals)
    .where(eq(schema.referrals.caseId, c.id))
    .orderBy(desc(schema.referrals.createdAt));
  const fileIds = files.map((f) => f.id);
  const auditTrail = await db().execute<{
    at: string;
    action: string;
    actor: string | null;
    target_type: string;
    details: Record<string, unknown>;
  }>(sql`
    SELECT l.at, l.action, u.full_name AS actor, l.target_type, l.details
    FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
    WHERE (l.target_type = 'case' AND l.target_id = ${c.id})
       OR (l.target_type = 'evidence' AND l.target_id = ANY(${sql.param(fileIds)}::text[]))
       OR (l.target_type = 'report' AND l.target_id = ANY(${sql.param(reportIds)}::text[]))
    ORDER BY l.id DESC LIMIT 100`);
  await audit({ actorId: actor.userId, action: "case.view", targetType: "case", targetId: c.id });
  return { case: c, reports, identifiers, files, notes, assignments, history, referrals, auditTrail: auditTrail.rows };
}

const TRANSITIONS: Record<string, string[]> = {
  new: ["assigned", "investigating", "closed"],
  assigned: ["investigating", "awaiting_info", "closed"],
  investigating: ["awaiting_info", "referred", "closed"],
  awaiting_info: ["investigating", "closed"],
  referred: ["investigating", "closed"],
  closed: ["investigating"], // re-open, reason required
};

export async function updateCase(actor: Actor, caseId: string, input: z.infer<typeof caseUpdateInput>) {
  requirePermission(actor, "case.update");
  return db().transaction(async (tx) => {
    const c = await loadCaseForActor(actor, caseId, tx);
    const patch: Partial<typeof schema.cases.$inferInsert> = {};
    if (input.status && input.status !== c.status) {
      if (!TRANSITIONS[c.status]?.includes(input.status))
        throw new AppError("conflict", `Cannot move a case from ${c.status} to ${input.status}`);
      if (c.status === "closed" && !input.reason) throw new AppError("validation_failed", "A reason is required to re-open");
      patch.status = input.status;
      patch.closedReason = input.status === "closed" ? (input.reason ?? null) : null;
      await tx
        .insert(schema.caseStatusHistory)
        .values({ caseId, fromStatus: c.status, toStatus: input.status, reason: input.reason ?? null, changedBy: actor.userId });
    }
    if (input.priority) patch.priority = input.priority;
    if (input.categoryCode) {
      const res = await tx.execute<{ sensitive: boolean }>(sql`
        SELECT f.sensitive FROM scam_categories c JOIN scam_families f ON f.code = c.family WHERE c.code = ${input.categoryCode}`);
      if (!res.rows[0]) throw new AppError("validation_failed", "Unknown category");
      patch.categoryCode = input.categoryCode;
      // Classification into F7 always moves the case into the restricted vault; never automatically out of it.
      if (res.rows[0].sensitive && c.sensitivity !== "sensitive") {
        patch.sensitivity = "sensitive";
        await tx.update(schema.reports).set({ sensitivity: "sensitive" }).where(eq(schema.reports.caseId, caseId));
        await tx.update(schema.evidence).set({ sensitivity: "sensitive" }).where(eq(schema.evidence.caseId, caseId));
      }
    }
    if (input.secondaryCodes) patch.secondaryCodes = input.secondaryCodes;
    if (!Object.keys(patch).length) return c;
    const [updated] = await tx.update(schema.cases).set(patch).where(eq(schema.cases.id, caseId)).returning();
    await audit(
      {
        actorId: actor.userId,
        action: "case.updated",
        targetType: "case",
        targetId: caseId,
        details: { ...patch } as Record<string, unknown>,
      },
      tx,
    );
    return updated;
  });
}

export async function assignCase(actor: Actor, caseId: string, input: z.infer<typeof assignInput>) {
  requirePermission(actor, "case.assign");
  return db().transaction(async (tx) => {
    const c = await loadCaseForActor(actor, caseId, tx);
    if (input.remove) {
      await tx
        .update(schema.caseAssignments)
        .set({ unassignedAt: new Date() })
        .where(
          and(
            eq(schema.caseAssignments.caseId, caseId),
            eq(schema.caseAssignments.userId, input.userId),
            isNull(schema.caseAssignments.unassignedAt),
          ),
        );
      await audit(
        {
          actorId: actor.userId,
          action: "case.unassigned",
          targetType: "case",
          targetId: caseId,
          details: { userId: input.userId },
        },
        tx,
      );
      return;
    }
    const roles = (
      await tx.select({ r: schema.userRoles.roleCode }).from(schema.userRoles).where(eq(schema.userRoles.userId, input.userId))
    ).map((x) => x.r);
    const [u] = await tx
      .select({ status: schema.users.status })
      .from(schema.users)
      .where(eq(schema.users.id, input.userId))
      .limit(1);
    if (!u || u.status !== "active" || !(roles.includes("investigator") || roles.includes("supervisor"))) {
      throw new AppError("validation_failed", "This person cannot be assigned to cases");
    }
    if (c.sensitivity === "sensitive" && !roles.includes("vault_investigator") && !roles.includes("supervisor")) {
      throw new AppError("validation_failed", "Sensitive cases can only be assigned to cleared investigators");
    }
    if (input.role === "lead") {
      await tx
        .update(schema.caseAssignments)
        .set({ role: "support" })
        .where(
          and(
            eq(schema.caseAssignments.caseId, caseId),
            eq(schema.caseAssignments.role, "lead"),
            isNull(schema.caseAssignments.unassignedAt),
          ),
        );
    }
    await tx
      .insert(schema.caseAssignments)
      .values({ caseId, userId: input.userId, role: input.role, assignedBy: actor.userId })
      .onConflictDoNothing();
    if (c.status === "new") {
      await tx.update(schema.cases).set({ status: "assigned" }).where(eq(schema.cases.id, caseId));
      await tx
        .insert(schema.caseStatusHistory)
        .values({ caseId, fromStatus: "new", toStatus: "assigned", changedBy: actor.userId });
    }
    await tx.insert(schema.notifications).values({
      userId: input.userId,
      kind: "case_assigned",
      title: `Assigned to ${c.caseNumber}`,
      link: `/staff/cases/${caseId}`,
    });
    await audit(
      {
        actorId: actor.userId,
        action: "case.assigned",
        targetType: "case",
        targetId: caseId,
        details: { userId: input.userId, role: input.role },
      },
      tx,
    );
  });
}

export async function addNote(actor: Actor, caseId: string, body: string) {
  requirePermission(actor, "case.note");
  await loadCaseForActor(actor, caseId);
  const [n] = await db()
    .insert(schema.internalNotes)
    .values({ caseId, authorId: actor.userId, body })
    .returning({ id: schema.internalNotes.id });
  await audit({
    actorId: actor.userId,
    action: "case.note_added",
    targetType: "case",
    targetId: caseId,
    details: { noteId: n!.id },
  });
  return n;
}

// ---------------------------------------------------------------- evidence
export async function downloadEvidence(actor: Actor, evidenceId: string, ctx: { ipHash: string }) {
  requirePermission(actor, "evidence.download");
  const [ev] = await db()
    .select()
    .from(schema.evidence)
    .where(and(eq(schema.evidence.id, evidenceId), isNull(schema.evidence.deletedAt)))
    .limit(1);
  if (!ev) throw hiddenForbidden();
  if (ev.caseId) await loadCaseForActor(actor, ev.caseId);
  else if (ev.reportId) await loadReportForActor(actor, ev.reportId);
  if (ev.sensitivity === "sensitive" && !can(actor, "case.read.sensitive")) throw hiddenForbidden();

  const allowUnscanned = env().NODE_ENV !== "production" && ev.scanStatus === "not_configured";
  if (ev.scanStatus !== "clean" && !allowUnscanned)
    throw new AppError("conflict", `File cannot be downloaded (scan status: ${ev.scanStatus})`);

  const data = await evidenceStore().get(ev.storageKey);
  const integrity = (await import("../security/crypto")).sha256Hex(data) === ev.storedSha256;
  await db()
    .insert(schema.evidenceCustody)
    .values({ evidenceId: ev.id, action: "downloaded", actorId: actor.userId, details: { integrity, ipHash: ctx.ipHash } });
  await audit({
    actorId: actor.userId,
    action: "evidence.downloaded",
    targetType: "evidence",
    targetId: ev.id,
    ipHash: ctx.ipHash,
    details: { integrity },
  });
  if (!integrity) throw new AppError("conflict", "Integrity check failed. The file has been flagged for review.");
  const ext =
    {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "application/pdf": "pdf",
      "audio/mpeg": "mp3",
      "audio/ogg": "ogg",
      "audio/mp4": "m4a",
    }[ev.mimeType] ?? "bin";
  return { data, mimeType: ev.mimeType, filename: `evidence-${ev.id.slice(0, 8)}.${ext}` };
}

export async function evidenceCustodyLog(actor: Actor, evidenceId: string) {
  requirePermission(actor, "evidence.view");
  const [ev] = await db().select().from(schema.evidence).where(eq(schema.evidence.id, evidenceId)).limit(1);
  if (!ev) throw hiddenForbidden();
  if (ev.caseId) await loadCaseForActor(actor, ev.caseId);
  else if (ev.reportId) await loadReportForActor(actor, ev.reportId);
  return db()
    .select({
      action: schema.evidenceCustody.action,
      at: schema.evidenceCustody.at,
      actor: schema.users.fullName,
      hash: schema.evidenceCustody.hash,
      prevHash: schema.evidenceCustody.prevHash,
      details: schema.evidenceCustody.details,
    })
    .from(schema.evidenceCustody)
    .leftJoin(schema.users, eq(schema.users.id, schema.evidenceCustody.actorId))
    .where(eq(schema.evidenceCustody.evidenceId, evidenceId))
    .orderBy(asc(schema.evidenceCustody.id));
}

// ---------------------------------------------------------------- referrals
export async function createReferral(actor: Actor, caseId: string, input: z.infer<typeof referralInput>) {
  requirePermission(actor, "referral.create");
  await loadCaseForActor(actor, caseId);
  const [ref] = await db()
    .insert(schema.referrals)
    .values({
      caseId,
      targetInstitution: input.targetInstitution,
      purpose: input.purpose,
      legalBasis: input.legalBasis,
      requestedBy: actor.userId,
    })
    .returning();
  await audit({
    actorId: actor.userId,
    action: "referral.created",
    targetType: "case",
    targetId: caseId,
    details: { referralId: ref!.id, target: input.targetInstitution },
  });
  return ref;
}

export async function listPendingReferrals(actor: Actor) {
  requirePermission(actor, "referral.approve");
  const res = await db().execute<{
    id: string;
    case_id: string;
    case_number: string;
    target_institution: string;
    purpose: string;
    legal_basis: string;
    requested_by: string;
    requester: string;
    created_at: string;
    sensitivity: string;
  }>(sql`
    SELECT r.id, r.case_id, c.case_number, r.target_institution, r.purpose, r.legal_basis, r.requested_by, u.full_name AS requester, r.created_at, c.sensitivity
    FROM referrals r JOIN cases c ON c.id = r.case_id JOIN users u ON u.id = r.requested_by
    WHERE r.status = 'pending_approval' AND (c.sensitivity <> 'sensitive' OR ${can(actor, "case.read.sensitive")})
    ORDER BY r.created_at`);
  return res.rows;
}

export async function decideReferral(actor: Actor, referralId: string, decision: "approve" | "reject") {
  requirePermission(actor, "referral.approve");
  const [ref] = await db().select().from(schema.referrals).where(eq(schema.referrals.id, referralId)).limit(1);
  if (!ref) throw hiddenForbidden();
  await loadCaseForActor(actor, ref.caseId);
  if (ref.status !== "pending_approval") throw new AppError("conflict", "Referral is not pending");
  if (ref.requestedBy === actor.userId) throw new AppError("forbidden", "A second person must approve this referral");
  await db()
    .update(schema.referrals)
    .set(
      decision === "approve" ? { status: "approved", approvedBy: actor.userId, approvedAt: new Date() } : { status: "rejected" },
    )
    .where(eq(schema.referrals.id, referralId));
  await audit({
    actorId: actor.userId,
    action: `referral.${decision === "approve" ? "approved" : "rejected"}`,
    targetType: "case",
    targetId: ref.caseId,
    details: { referralId },
  });
}

// ---------------------------------------------------------------- public status of identifiers
export async function setIdentifierPublicStatus(actor: Actor, input: z.infer<typeof identifierStatusInput>) {
  requirePermission(actor, "identifier.publish");
  if (input.status !== "none" && !input.noteEn && !input.noteSo)
    throw new AppError("validation_failed", "A public note is required");
  const values = {
    publicStatus: input.status,
    publicNoteSo: input.noteSo ?? null,
    publicNoteEn: input.noteEn ?? null,
    publicUpdatedAt: new Date(),
    publicUpdatedBy: actor.userId,
  };
  const table = input.kind === "phone" ? schema.phoneNumbers : schema.mobileMoneyAccounts;
  const res = await db().update(table).set(values).where(eq(table.id, input.id)).returning({ id: table.id });
  if (!res.length) throw new AppError("not_found");
  await audit({
    actorId: actor.userId,
    action: "identifier.public_status_set",
    targetType: input.kind,
    targetId: input.id,
    details: { status: input.status },
  });
}

export async function assignableStaff(actor: Actor) {
  requirePermission(actor, "case.assign");
  const res = await db().execute<{ id: string; full_name: string; staff_id: string; roles: string[] }>(sql`
    SELECT u.id, u.full_name, u.staff_id, array_agg(ur.role_code) AS roles
    FROM users u JOIN user_roles ur ON ur.user_id = u.id
    WHERE u.status = 'active'
    GROUP BY u.id HAVING bool_or(ur.role_code IN ('investigator','supervisor'))
    ORDER BY u.full_name`);
  return res.rows;
}

export async function myNotifications(actor: Actor) {
  return db()
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, actor.userId))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(20);
}

export async function dashboardCounts(actor: Actor) {
  const sens = can(actor, "case.read.sensitive");
  const res = await db().execute<{
    new_reports: number;
    sensitive_reports: number;
    my_cases: number;
    open_cases: number;
    pending_referrals: number;
    pending_alerts: number;
    suggested_duplicates: number;
  }>(sql`
    SELECT
      (SELECT count(*)::int FROM reports WHERE status = 'received' AND (sensitivity <> 'sensitive' OR ${sens})) AS new_reports,
      (SELECT count(*)::int FROM reports WHERE status = 'received' AND sensitivity = 'sensitive' AND ${sens}) AS sensitive_reports,
      (SELECT count(*)::int FROM case_assignments a JOIN cases c ON c.id = a.case_id WHERE a.user_id = ${actor.userId} AND a.unassigned_at IS NULL AND c.status <> 'closed') AS my_cases,
      (SELECT count(*)::int FROM cases c WHERE c.status <> 'closed' AND (c.sensitivity <> 'sensitive' OR ${sens})
         AND (${can(actor, "case.read.all")} OR EXISTS (SELECT 1 FROM case_assignments a WHERE a.case_id = c.id AND a.user_id = ${actor.userId} AND a.unassigned_at IS NULL))) AS open_cases,
      (SELECT count(*)::int FROM referrals WHERE status = 'pending_approval') AS pending_referrals,
      (SELECT count(*)::int FROM alerts WHERE status = 'pending_approval') AS pending_alerts,
      (SELECT count(*)::int FROM duplicate_links WHERE status = 'suggested') AS suggested_duplicates`);
  return res.rows[0]!;
}
