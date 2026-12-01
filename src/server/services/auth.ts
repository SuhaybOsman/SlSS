import "server-only";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db, schema } from "../db/client";
import { burnVerifyTime, hashSecret, passwordProblems, verifySecret } from "../auth/password";
import { createSession, revokeAllSessions, revokeSession, type Actor } from "../auth/session";
import { generateTotpSecret, otpauthUri, verifyTotp } from "../auth/totp";
import { AppError } from "../http/errors";
import { decryptField, encryptField } from "../security/crypto";
import { hit, LIMITS, reset } from "../security/rate-limit";
import { audit, securityEvent } from "./audit";

export const MAX_FAILED_LOGINS = 3;
export const LOCK_MINUTES = 30;
const GENERIC = "Staff ID or password is incorrect";

export async function login(input: { staffId: string; password: string }, ctx: { ipHash: string; userAgent: string | null }) {
  const ipLimit = await hit(LIMITS.loginIp(ctx.ipHash));
  const acctLimit = await hit(LIMITS.loginAccount(input.staffId));
  if (!ipLimit.ok || !acctLimit.ok) {
    await securityEvent("login_rate_limited", "medium", { ipHash: ctx.ipHash, details: { staffId: input.staffId } });
    throw new AppError(
      "rate_limited",
      "Too many sign-in attempts. Please wait and try again.",
      undefined,
      Math.max(ipLimit.retryAfterSec, acctLimit.retryAfterSec),
    );
  }

  const [user] = await db().select().from(schema.users).where(eq(schema.users.staffId, input.staffId)).limit(1);
  if (!user) {
    await burnVerifyTime(input.password);
    await securityEvent("login_unknown_account", "low", { ipHash: ctx.ipHash });
    throw new AppError("unauthenticated", GENERIC);
  }

  const ok = await verifySecret(user.passwordHash, input.password);
  const now = new Date();
  if (!ok) {
    const failed = user.failedAttempts + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    await db()
      .update(schema.users)
      .set({
        failedAttempts: lock ? 0 : failed,
        lockedUntil: lock ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : user.lockedUntil,
      })
      .where(eq(schema.users.id, user.id));
    await audit({
      actorId: user.id,
      action: "auth.login_failed",
      targetType: "user",
      targetId: user.id,
      ipHash: ctx.ipHash,
      details: { attempt: failed },
    });
    if (lock)
      await securityEvent("account_locked", "high", { userId: user.id, ipHash: ctx.ipHash, details: { minutes: LOCK_MINUTES } });
    throw new AppError("unauthenticated", GENERIC);
  }
  if (user.status !== "active") {
    await securityEvent("login_inactive_account", "medium", { userId: user.id, ipHash: ctx.ipHash });
    throw new AppError("locked", "This account is not active. Contact your supervisor.");
  }
  if (user.lockedUntil && user.lockedUntil > now) {
    throw new AppError("locked", "This account is temporarily locked. Try again later or contact your supervisor.");
  }

  await db().update(schema.users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(schema.users.id, user.id));
  await reset(LIMITS.loginAccount(input.staffId).key);
  const session = await createSession(user.id, { mfaVerified: false, ipHash: ctx.ipHash, userAgent: ctx.userAgent });
  await audit({ actorId: user.id, action: "auth.password_ok", targetType: "user", targetId: user.id, ipHash: ctx.ipHash });

  const canEnrol = !user.mfaEnabled && !!user.mfaEnrolUntil && user.mfaEnrolUntil > now;
  return {
    token: session.token,
    next: user.mfaEnabled ? ("mfa" as const) : canEnrol ? ("mfa_setup" as const) : ("mfa_blocked" as const),
  };
}

export async function beginMfaSetup(actor: Actor) {
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, actor.userId)).limit(1);
  if (!user || user.mfaEnabled) throw new AppError("conflict", "Two-step verification is already set up");
  if (!user.mfaEnrolUntil || user.mfaEnrolUntil < new Date()) {
    throw new AppError("forbidden", "Enrolment window closed. Ask an administrator to reset two-step verification.");
  }
  const secret = generateTotpSecret();
  await db()
    .update(schema.users)
    .set({ mfaSecretEnc: encryptField(secret, `mfa:${user.id}`) })
    .where(eq(schema.users.id, user.id));
  const uri = otpauthUri(secret, user.staffId);
  const qrSvg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  await audit({ actorId: user.id, action: "auth.mfa_setup_started", targetType: "user", targetId: user.id });
  return { secret, qrSvg };
}

/** Verifies the TOTP code, then replaces the pending session with a full one (prevents session fixation). */
export async function verifyMfa(actor: Actor, code: string, ctx: { ipHash: string; userAgent: string | null }) {
  const lim = await hit(LIMITS.mfa(actor.sessionId));
  if (!lim.ok) {
    await revokeSession(actor.sessionId);
    await securityEvent("mfa_rate_limited", "high", { userId: actor.userId, ipHash: ctx.ipHash });
    throw new AppError("rate_limited", "Too many attempts. Sign in again.");
  }
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, actor.userId)).limit(1);
  if (!user?.mfaSecretEnc) throw new AppError("bad_request", "Two-step verification is not set up");
  const secret = decryptField(user.mfaSecretEnc, `mfa:${user.id}`);
  const step = verifyTotp(secret, code, user.mfaLastStep ?? null);
  if (step === null) {
    await audit({ actorId: user.id, action: "auth.mfa_failed", targetType: "user", targetId: user.id, ipHash: ctx.ipHash });
    throw new AppError("unauthenticated", "The code is not correct");
  }
  const firstEnrolment = !user.mfaEnabled;
  await db()
    .update(schema.users)
    .set({ mfaEnabled: true, mfaLastStep: step, mfaEnrolUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.users.id, user.id));
  await revokeSession(actor.sessionId);
  const session = await createSession(user.id, { mfaVerified: true, ipHash: ctx.ipHash, userAgent: ctx.userAgent });
  await audit({
    actorId: user.id,
    action: firstEnrolment ? "auth.mfa_enrolled" : "auth.login",
    targetType: "user",
    targetId: user.id,
    ipHash: ctx.ipHash,
  });
  return { token: session.token, mustChangePassword: user.mustChangePassword };
}

export async function changePassword(actor: Actor, current: string, next: string) {
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, actor.userId)).limit(1);
  if (!user || !(await verifySecret(user.passwordHash, current)))
    throw new AppError("unauthenticated", "Current password is not correct");
  const problems = passwordProblems(next, [user.staffId, ...user.fullName.split(/\s+/)]);
  if (await verifySecret(user.passwordHash, next)) problems.push("same_as_current");
  if (problems.length) throw new AppError("validation_failed", "Choose a stronger password", problems);
  await db()
    .update(schema.users)
    .set({ passwordHash: await hashSecret(next), mustChangePassword: false, passwordChangedAt: new Date() })
    .where(eq(schema.users.id, user.id));
  await revokeAllSessions(user.id);
  await audit({ actorId: user.id, action: "auth.password_changed", targetType: "user", targetId: user.id });
}

export async function logout(actor: Actor) {
  await revokeSession(actor.sessionId);
  await audit({ actorId: actor.userId, action: "auth.logout", targetType: "user", targetId: actor.userId });
}
