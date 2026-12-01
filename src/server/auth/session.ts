import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "../db/client";
import { env } from "../env";
import { randomToken, sha256Hex } from "../security/crypto";

export const IDLE_MINUTES = 15;
export const ABSOLUTE_HOURS = 8;
export const PENDING_MFA_MINUTES = 10;

export function cookieName(): string {
  // __Host- prefix: Secure, Path=/, no Domain — cannot be set by a sub-domain.
  return env().NODE_ENV === "production" ? "__Host-slss_sid" : "slss_sid";
}

export type Actor = {
  sessionId: string;
  userId: string;
  staffId: string;
  fullName: string;
  mfaVerified: boolean;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  csrfToken: string;
  roles: string[];
  permissions: Set<string>;
};

export async function createSession(userId: string, opts: { mfaVerified: boolean; ipHash: string; userAgent: string | null }) {
  const token = randomToken(32);
  const id = sha256Hex(token);
  const minutes = opts.mfaVerified ? ABSOLUTE_HOURS * 60 : PENDING_MFA_MINUTES;
  await db()
    .insert(schema.sessions)
    .values({
      id,
      userId,
      mfaVerified: opts.mfaVerified,
      csrfToken: randomToken(24),
      ipHash: opts.ipHash,
      userAgent: opts.userAgent?.slice(0, 300) ?? null,
      expiresAt: new Date(Date.now() + minutes * 60_000),
    });
  return { token, id };
}

export async function revokeSession(id: string): Promise<void> {
  await db().update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.id, id));
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await db()
    .update(schema.sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.sessions.userId, userId), isNull(schema.sessions.revokedAt)));
}

/** Resolve a raw session token to an Actor, enforcing expiry, idle timeout and account state. */
export async function actorFromToken(token: string | undefined): Promise<Actor | null> {
  if (!token || token.length < 40 || token.length > 64) return null;
  const id = sha256Hex(token);
  const now = new Date();
  const rows = await db()
    .select({ s: schema.sessions, u: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, id), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, now)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.u.status !== "active") return null;
  if (row.u.lockedUntil && row.u.lockedUntil > now) return null;
  if (now.getTime() - row.s.lastSeenAt.getTime() > IDLE_MINUTES * 60_000) {
    await revokeSession(id);
    return null;
  }
  if (now.getTime() - row.s.lastSeenAt.getTime() > 60_000) {
    await db().update(schema.sessions).set({ lastSeenAt: now }).where(eq(schema.sessions.id, id));
  }
  const perms = await db().execute<{ role_code: string; permission_code: string | null }>(sql`
    SELECT ur.role_code, rp.permission_code
    FROM user_roles ur LEFT JOIN role_permissions rp ON rp.role_code = ur.role_code
    WHERE ur.user_id = ${row.u.id}`);
  const roles = [...new Set(perms.rows.map((r) => r.role_code))];
  const permissions = new Set(perms.rows.map((r) => r.permission_code).filter((p): p is string => !!p));
  return {
    sessionId: id,
    userId: row.u.id,
    staffId: row.u.staffId,
    fullName: row.u.fullName,
    mfaVerified: row.s.mfaVerified,
    mfaEnabled: row.u.mfaEnabled,
    mustChangePassword: row.u.mustChangePassword,
    csrfToken: row.s.csrfToken,
    roles,
    permissions,
  };
}

export async function readSessionCookie(): Promise<string | undefined> {
  return (await cookies()).get(cookieName())?.value;
}

export async function setSessionCookie(token: string, mfaVerified: boolean): Promise<void> {
  (await cookies()).set(cookieName(), token, {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: (mfaVerified ? ABSOLUTE_HOURS * 60 : PENDING_MFA_MINUTES) * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(cookieName());
}

/** For server components: the fully authenticated actor, or null. */
export async function currentActor(): Promise<Actor | null> {
  return actorFromToken(await readSessionCookie());
}
