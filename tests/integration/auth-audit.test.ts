import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/server/db/client";
import { login, verifyMfa } from "@/server/services/auth";
import { actorFromToken } from "@/server/auth/session";
import { hotp } from "@/server/auth/totp";
import { hit } from "@/server/security/rate-limit";

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const PASSWORD = "Demo#2026-slss!";
const ctx = { ipHash: "auth-test", userAgent: "vitest" };

describe("sign-in", () => {
  it("password then TOTP produces a fully authenticated, rotated session", async () => {
    const r = await login({ staffId: "JSL-SP-0150", password: PASSWORD }, ctx);
    expect(r.next).toBe("mfa");
    const pending = await actorFromToken(r.token);
    expect(pending!.mfaVerified).toBe(false);
    const code = hotp(SECRET, Math.floor(Date.now() / 30000));
    const done = await verifyMfa(pending!, code, ctx);
    expect(await actorFromToken(r.token)).toBeNull(); // old session revoked
    const full = await actorFromToken(done.token);
    expect(full!.mfaVerified).toBe(true);
    // replay of the same code is rejected
    const again = await login({ staffId: "JSL-SP-0150", password: PASSWORD }, ctx);
    const p2 = await actorFromToken(again.token);
    await expect(verifyMfa(p2!, code, ctx)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("uses one generic message for unknown accounts and wrong passwords", async () => {
    const a = await login({ staffId: "NOBODY-1", password: "x" }, ctx).catch((e) => e);
    const b = await login({ staffId: "OVS-AU-0009", password: "wrong-password" }, ctx).catch((e) => e);
    expect(a.message).toBe(b.message);
  });

  it("locks the account after 3 wrong passwords and raises a security event", async () => {
    for (let i = 0; i < 3; i++)
      await login({ staffId: "ANL-0201", password: `wrong-${i}` }, { ...ctx, ipHash: `lock-${i}` }).catch(() => null);
    const [u] = await db().select().from(schema.users).where(eq(schema.users.staffId, "ANL-0201"));
    expect(u!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    await expect(login({ staffId: "ANL-0201", password: PASSWORD }, { ...ctx, ipHash: "lock-x" })).rejects.toMatchObject({
      code: "locked",
    });
    const ev = await db().select().from(schema.securityEvents).where(eq(schema.securityEvents.kind, "account_locked"));
    expect(ev.length).toBeGreaterThan(0);
    await db().update(schema.users).set({ lockedUntil: null, failedAttempts: 0 }).where(eq(schema.users.staffId, "ANL-0201")); // restore for other tests
  });

  it("rate-limits repeated attempts per account", async () => {
    const results = [];
    for (let i = 0; i < 7; i++)
      results.push(await login({ staffId: "ZZZ-0000", password: "x" }, { ...ctx, ipHash: `rl-${i}` }).catch((e) => e.code));
    expect(results).toContain("rate_limited");
  });

  it("idle sessions expire", async () => {
    const r = await login({ staffId: "OVS-AU-0009", password: PASSWORD }, { ...ctx, ipHash: "idle" });
    const pending = await actorFromToken(r.token);
    await db()
      .update(schema.sessions)
      .set({ lastSeenAt: new Date(Date.now() - 16 * 60_000) })
      .where(eq(schema.sessions.id, pending!.sessionId));
    expect(await actorFromToken(r.token)).toBeNull();
  });
});

describe("rate limiter", () => {
  it("blocks after the limit within the window", async () => {
    const lim = { key: "test:x", max: 3, windowSec: 60 };
    const r = [await hit(lim), await hit(lim), await hit(lim), await hit(lim)];
    expect(r.map((x) => x.ok)).toEqual([true, true, true, false]);
    expect(r[3]!.retryAfterSec).toBeGreaterThan(0);
  });
});

const pgMessage = async (p: Promise<unknown>) => {
  try {
    await p;
    return "no error";
  } catch (e) {
    const err = e as { message: string; cause?: { message?: string } };
    return err.cause?.message ?? err.message;
  }
};

describe("audit log integrity", () => {
  it("is append-only", async () => {
    expect(await pgMessage(db().execute(sql`UPDATE audit_logs SET action = 'tampered' WHERE id = 1`))).toMatch(/append-only/);
    expect(await pgMessage(db().execute(sql`DELETE FROM audit_logs WHERE id = 1`))).toMatch(/append-only/);
    expect(await pgMessage(db().execute(sql`TRUNCATE audit_logs`))).toMatch(/append-only/);
  });
  it("hash chain verifies", async () => {
    const r = await db().execute<{ broken: number | null }>(sql`SELECT verify_audit_chain() AS broken`);
    expect(r.rows[0]!.broken).toBeNull();
  });
  it("custody log is append-only too", async () => {
    expect(await pgMessage(db().execute(sql`DELETE FROM evidence_custody`))).toMatch(/append-only/);
  });
});
