import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../db/client";
import { hashSecret } from "../auth/password";
import { requirePermission, can } from "../auth/rbac";
import { revokeAllSessions, type Actor } from "../auth/session";
import { AppError } from "../http/errors";
import { randomToken } from "../security/crypto";
import { audit } from "./audit";
import type { categoryUpdateInput, settingUpdateInput, userCreateInput, userUpdateInput } from "@/lib/validation";

const ENROL_HOURS = 72;

export async function listUsers(actor: Actor) {
  requirePermission(actor, "user.manage");
  const res = await db().execute<{
    id: string;
    staff_id: string;
    full_name: string;
    email: string | null;
    status: string;
    mfa_enabled: boolean;
    locked_until: string | null;
    last_login_at: string | null;
    roles: string[];
  }>(sql`
    SELECT u.id, u.staff_id, u.full_name, u.email, u.status, u.mfa_enabled, u.locked_until, u.last_login_at,
           coalesce(array_agg(ur.role_code) FILTER (WHERE ur.role_code IS NOT NULL), '{}') AS roles
    FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id
    GROUP BY u.id ORDER BY u.full_name`);
  return res.rows;
}

/** Creates a staff account with a one-time temporary password and a 72 h MFA enrolment window. */
export async function createUser(actor: Actor, input: z.infer<typeof userCreateInput>) {
  requirePermission(actor, "user.manage");
  if (input.roles.includes("admin") && !can(actor, "role.manage")) throw new AppError("forbidden");
  const tempPassword = `${randomToken(12)}-${randomToken(4)}`;
  try {
    return await db().transaction(async (tx) => {
      const [u] = await tx
        .insert(schema.users)
        .values({
          staffId: input.staffId,
          fullName: input.fullName,
          email: input.email ?? null,
          passwordHash: await hashSecret(tempPassword),
          mustChangePassword: true,
          mfaEnrolUntil: new Date(Date.now() + ENROL_HOURS * 3600_000),
        })
        .returning({ id: schema.users.id });
      for (const role of input.roles)
        await tx.insert(schema.userRoles).values({ userId: u!.id, roleCode: role, grantedBy: actor.userId });
      await audit(
        {
          actorId: actor.userId,
          action: "user.created",
          targetType: "user",
          targetId: u!.id,
          details: { staffId: input.staffId, roles: input.roles },
        },
        tx,
      );
      // The temporary password is returned once, to be handed over in person. It is never stored or logged.
      return { id: u!.id, tempPassword };
    });
  } catch (e) {
    if (e instanceof Error && /unique/i.test(e.message)) throw new AppError("conflict", "Staff ID or email already exists");
    throw e;
  }
}

export async function updateUser(actor: Actor, userId: string, input: z.infer<typeof userUpdateInput>) {
  requirePermission(actor, "user.manage");
  if (userId === actor.userId && input.action !== "revoke_sessions")
    throw new AppError("forbidden", "You cannot change your own account here");
  const [u] = await db().select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) throw new AppError("not_found");
  switch (input.action) {
    case "lock":
      await db().update(schema.users).set({ status: "locked" }).where(eq(schema.users.id, userId));
      await revokeAllSessions(userId);
      break;
    case "unlock":
      await db()
        .update(schema.users)
        .set({ status: "active", lockedUntil: null, failedAttempts: 0 })
        .where(eq(schema.users.id, userId));
      break;
    case "disable":
      await db().update(schema.users).set({ status: "disabled" }).where(eq(schema.users.id, userId));
      await revokeAllSessions(userId);
      break;
    case "reset_mfa":
      await db()
        .update(schema.users)
        .set({
          mfaEnabled: false,
          mfaSecretEnc: null,
          mfaLastStep: null,
          mfaEnrolUntil: new Date(Date.now() + ENROL_HOURS * 3600_000),
        })
        .where(eq(schema.users.id, userId));
      await revokeAllSessions(userId);
      break;
    case "revoke_sessions":
      await revokeAllSessions(userId);
      break;
    case "set_roles": {
      requirePermission(actor, "role.manage");
      if (!input.roles?.length) throw new AppError("validation_failed", "At least one role is required");
      await db().transaction(async (tx) => {
        await tx.delete(schema.userRoles).where(eq(schema.userRoles.userId, userId));
        for (const role of input.roles!)
          await tx.insert(schema.userRoles).values({ userId, roleCode: role, grantedBy: actor.userId });
      });
      break;
    }
  }
  await audit({
    actorId: actor.userId,
    action: `user.${input.action}`,
    targetType: "user",
    targetId: userId,
    details: input.roles ? { roles: input.roles } : {},
  });
}

export async function rolesWithPermissions(actor: Actor) {
  requirePermission(actor, "user.manage");
  const roles = await db().select().from(schema.roles).orderBy(asc(schema.roles.code));
  const perms = await db().select().from(schema.permissions).orderBy(asc(schema.permissions.code));
  const links = await db().select().from(schema.rolePermissions);
  return { roles, permissions: perms, links };
}

export async function toggleRolePermission(actor: Actor, roleCode: string, permissionCode: string, enabled: boolean) {
  requirePermission(actor, "role.manage");
  // Guard rails: administrators must never gain case-content permissions (separation of duties).
  if (roleCode === "admin" && /^(case|evidence|report)\./.test(permissionCode) && enabled) {
    throw new AppError("forbidden", "Administrators cannot hold case-content permissions");
  }
  if (enabled) await db().insert(schema.rolePermissions).values({ roleCode, permissionCode }).onConflictDoNothing();
  else
    await db()
      .delete(schema.rolePermissions)
      .where(and(eq(schema.rolePermissions.roleCode, roleCode), eq(schema.rolePermissions.permissionCode, permissionCode)));
  await audit({
    actorId: actor.userId,
    action: "role.permission_changed",
    targetType: "role",
    targetId: roleCode,
    details: { permissionCode, enabled },
  });
}

export async function listCategories(actor: Actor) {
  requirePermission(actor, "category.manage");
  const res = await db().execute<{
    code: string;
    family: string;
    name_en: string;
    name_so: string;
    is_active: boolean;
    keywords: string[];
    sensitive: boolean;
  }>(sql`
    SELECT c.code, c.family, c.name_en, c.name_so, c.is_active, f.sensitive,
      coalesce((SELECT array_agg(k.keyword ORDER BY k.keyword) FROM scam_keywords k WHERE k.code = c.code), '{}') AS keywords
    FROM scam_categories c JOIN scam_families f ON f.code = c.family ORDER BY c.family, c.code`);
  return res.rows;
}

export async function updateCategory(actor: Actor, code: string, input: z.infer<typeof categoryUpdateInput>) {
  requirePermission(actor, "category.manage");
  if (!/^T\d{2}$/.test(code)) throw new AppError("not_found");
  if (input.isActive !== undefined)
    await db().update(schema.scamCategories).set({ isActive: input.isActive }).where(eq(schema.scamCategories.code, code));
  if (input.addKeyword) await db().insert(schema.scamKeywords).values({ code, keyword: input.addKeyword }).onConflictDoNothing();
  if (input.removeKeyword)
    await db()
      .delete(schema.scamKeywords)
      .where(and(eq(schema.scamKeywords.code, code), eq(schema.scamKeywords.keyword, input.removeKeyword)));
  await audit({ actorId: actor.userId, action: "category.updated", targetType: "category", targetId: code, details: input });
}

export async function listSettings(actor: Actor) {
  requirePermission(actor, "settings.manage");
  return db().select().from(schema.systemSettings).orderBy(asc(schema.systemSettings.key));
}

export async function updateSetting(actor: Actor, input: z.infer<typeof settingUpdateInput>) {
  requirePermission(actor, "settings.manage");
  await db()
    .update(schema.systemSettings)
    .set({ value: input.value, updatedBy: actor.userId, updatedAt: new Date() })
    .where(eq(schema.systemSettings.key, input.key));
  await audit({
    actorId: actor.userId,
    action: "settings.updated",
    targetType: "setting",
    targetId: input.key,
    details: { value: input.value },
  });
}

export async function listAudit(actor: Actor, opts: { action?: string; before?: number } = {}) {
  requirePermission(actor, "audit.read");
  const action = opts.action && /^[a-z_.]{2,64}$/.test(opts.action) ? opts.action : null;
  const before = opts.before && Number.isSafeInteger(opts.before) ? opts.before : null;
  const res = await db().execute<{
    id: number;
    at: string;
    actor: string | null;
    actor_type: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    hash: string;
  }>(sql`
    SELECT l.id, l.at, u.staff_id AS actor, l.actor_type, l.action, l.target_type, l.target_id, l.hash
    FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
    WHERE (${action}::text IS NULL OR l.action LIKE ${action ?? ""} || '%') AND (${before}::bigint IS NULL OR l.id < ${before})
    ORDER BY l.id DESC LIMIT 100`);
  return res.rows;
}

export async function verifyAuditChain(actor: Actor) {
  requirePermission(actor, "audit.read");
  const res = await db().execute<{ broken: number | null }>(sql`SELECT verify_audit_chain() AS broken`);
  const broken = res.rows[0]?.broken ?? null;
  await audit({ actorId: actor.userId, action: "audit.chain_verified", details: { intact: broken === null } });
  return { intact: broken === null, firstBrokenId: broken };
}

export async function listSecurityEvents(actor: Actor) {
  requirePermission(actor, "security.read");
  return db().select().from(schema.securityEvents).orderBy(desc(schema.securityEvents.id)).limit(200);
}

export async function systemHealth(actor: Actor) {
  requirePermission(actor, "security.read");
  const started = Date.now();
  const dbOk = await db()
    .execute(sql`SELECT 1`)
    .then(
      () => true,
      () => false,
    );
  const dbMs = Date.now() - started;
  const counts = await db().execute<{
    users: number;
    active_sessions: number;
    locked: number;
    events_24h: number;
    high_events_24h: number;
    lookups_24h: number;
    reports_24h: number;
    unscanned: number;
  }>(sql`
    SELECT
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM sessions WHERE revoked_at IS NULL AND expires_at > now()) AS active_sessions,
      (SELECT count(*)::int FROM users WHERE status = 'locked' OR locked_until > now()) AS locked,
      (SELECT count(*)::int FROM security_events WHERE at > now() - interval '24 hours') AS events_24h,
      (SELECT count(*)::int FROM security_events WHERE at > now() - interval '24 hours' AND severity IN ('high','critical')) AS high_events_24h,
      (SELECT count(*)::int FROM lookup_queries WHERE at > now() - interval '24 hours') AS lookups_24h,
      (SELECT count(*)::int FROM reports WHERE created_at > now() - interval '24 hours') AS reports_24h,
      (SELECT count(*)::int FROM evidence WHERE scan_status <> 'clean') AS unscanned`);
  return { dbOk, dbMs, ...counts.rows[0]! };
}
