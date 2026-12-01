import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../db/client";
import { can, requirePermission } from "../auth/rbac";
import type { Actor } from "../auth/session";
import { AppError } from "../http/errors";
import { randomToken } from "../security/crypto";
import { audit } from "./audit";
import type { alertInput } from "@/lib/validation";

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "alert"}-${randomToken(3)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "x")}`;
}

export async function listAlertsForStaff(actor: Actor) {
  if (!can(actor, "alert.draft") && !can(actor, "alert.approve")) throw new AppError("forbidden");
  const res = await db().execute<{
    id: string;
    slug: string;
    title_en: string;
    title_so: string;
    status: string;
    severity: string;
    created_by: string;
    author: string;
    approver: string | null;
    published_at: string | null;
    created_at: string;
  }>(sql`
    SELECT a.id, a.slug, a.title_en, a.title_so, a.status, a.severity, a.created_by, u.full_name AS author, v.full_name AS approver, a.published_at, a.created_at
    FROM alerts a JOIN users u ON u.id = a.created_by LEFT JOIN users v ON v.id = a.approved_by
    ORDER BY CASE a.status WHEN 'pending_approval' THEN 0 WHEN 'draft' THEN 1 WHEN 'published' THEN 2 ELSE 3 END, a.created_at DESC
    LIMIT 200`);
  return res.rows;
}

export async function getAlertForStaff(actor: Actor, id: string) {
  if (!can(actor, "alert.draft") && !can(actor, "alert.approve")) throw new AppError("forbidden");
  const [a] = await db().select().from(schema.alerts).where(eq(schema.alerts.id, id)).limit(1);
  if (!a) throw new AppError("not_found");
  return a;
}

export async function createAlert(actor: Actor, input: z.infer<typeof alertInput>) {
  requirePermission(actor, "alert.draft");
  const [a] = await db()
    .insert(schema.alerts)
    .values({
      ...input,
      categoryCode: input.categoryCode ?? null,
      slug: slugify(input.titleEn),
      createdBy: actor.userId,
      status: "draft",
    })
    .returning({ id: schema.alerts.id });
  await audit({ actorId: actor.userId, action: "alert.drafted", targetType: "alert", targetId: a!.id });
  return a!;
}

export async function updateAlert(actor: Actor, id: string, input: z.infer<typeof alertInput>) {
  requirePermission(actor, "alert.draft");
  const [a] = await db().select().from(schema.alerts).where(eq(schema.alerts.id, id)).limit(1);
  if (!a) throw new AppError("not_found");
  if (a.status === "published")
    throw new AppError("conflict", "Published alerts cannot be edited. Retract and create a new one.");
  await db()
    .update(schema.alerts)
    .set({ ...input, categoryCode: input.categoryCode ?? null, status: "draft", approvedBy: null })
    .where(eq(schema.alerts.id, id));
  await audit({ actorId: actor.userId, action: "alert.edited", targetType: "alert", targetId: id });
}

/**
 * Publishing workflow with a two-person rule:
 * draft --submit--> pending_approval --approve (different person)--> published --retract--> retracted
 * The database also enforces approved_by <> created_by.
 */
export async function alertAction(actor: Actor, id: string, action: "submit" | "approve" | "retract") {
  const [a] = await db().select().from(schema.alerts).where(eq(schema.alerts.id, id)).limit(1);
  if (!a) throw new AppError("not_found");
  if (action === "submit") {
    requirePermission(actor, "alert.draft");
    if (a.status !== "draft") throw new AppError("conflict", "Only drafts can be submitted");
    await db().update(schema.alerts).set({ status: "pending_approval" }).where(eq(schema.alerts.id, id));
  } else if (action === "approve") {
    requirePermission(actor, "alert.approve");
    if (a.status !== "pending_approval") throw new AppError("conflict", "Alert is not waiting for approval");
    if (a.createdBy === actor.userId) throw new AppError("forbidden", "A second person must approve and publish this alert");
    await db()
      .update(schema.alerts)
      .set({ status: "published", approvedBy: actor.userId, publishedAt: new Date() })
      .where(eq(schema.alerts.id, id));
  } else {
    requirePermission(actor, "alert.approve");
    if (a.status !== "published") throw new AppError("conflict", "Only published alerts can be retracted");
    await db().update(schema.alerts).set({ status: "retracted", retractedAt: new Date() }).where(eq(schema.alerts.id, id));
  }
  await audit({ actorId: actor.userId, action: `alert.${action}`, targetType: "alert", targetId: id });
}

export async function recentPublished() {
  return db()
    .select()
    .from(schema.alerts)
    .where(eq(schema.alerts.status, "published"))
    .orderBy(desc(schema.alerts.publishedAt))
    .limit(5);
}
