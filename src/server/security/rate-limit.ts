import "server-only";
import Redis from "ioredis";
import { env } from "../env";

/**
 * Fixed-window rate limiter. Redis in every shared environment (required in
 * production by env()). Falls back to process memory for local development
 * and tests only.
 */
export type Limit = { key: string; max: number; windowSec: number };
export type LimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

let redis: Redis | null | undefined;
const memory = new Map<string, { count: number; resetAt: number }>();

function client(): Redis | null {
  if (redis !== undefined) return redis;
  const url = env().REDIS_URL;
  // Queue commands while the first connection is being made (otherwise the first request after a
  // restart would fail closed), but bound every command so a Redis outage fails fast.
  redis = url
    ? new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: true, connectTimeout: 2000, commandTimeout: 1500 })
    : null;
  redis?.on("error", () => undefined); // surfaced through failed commands below
  return redis;
}

export async function hit(limit: Limit): Promise<LimitResult> {
  const k = `rl:${limit.key}`;
  const r = client();
  if (r) {
    try {
      const res = await r.multi().incr(k).expire(k, limit.windowSec, "NX").ttl(k).exec();
      const count = Number(res?.[0]?.[1] ?? 0);
      const ttl = Number(res?.[2]?.[1] ?? limit.windowSec);
      return {
        ok: count <= limit.max,
        remaining: Math.max(0, limit.max - count),
        retryAfterSec: ttl > 0 ? ttl : limit.windowSec,
      };
    } catch {
      // Fail closed for abuse-sensitive limits: deny when the limiter is unavailable in production.
      if (env().NODE_ENV === "production") return { ok: false, remaining: 0, retryAfterSec: 60 };
    }
  }
  const now = Date.now();
  const cur = memory.get(k);
  if (!cur || cur.resetAt <= now) {
    memory.set(k, { count: 1, resetAt: now + limit.windowSec * 1000 });
    return { ok: true, remaining: limit.max - 1, retryAfterSec: limit.windowSec };
  }
  cur.count += 1;
  return {
    ok: cur.count <= limit.max,
    remaining: Math.max(0, limit.max - cur.count),
    retryAfterSec: Math.ceil((cur.resetAt - now) / 1000),
  };
}

export async function reset(key: string): Promise<void> {
  const k = `rl:${key}`;
  memory.delete(k);
  const r = client();
  if (r) await r.del(k).catch(() => undefined);
}

/** Central catalogue so limits are reviewed in one place. */
export const LIMITS = {
  loginIp: (ip: string) => ({ key: `login:ip:${ip}`, max: 20, windowSec: 900 }),
  loginAccount: (staffId: string) => ({ key: `login:acct:${staffId}`, max: 5, windowSec: 900 }),
  mfa: (sessionId: string) => ({ key: `mfa:${sessionId}`, max: 5, windowSec: 300 }),
  reportIp: (ip: string) => ({ key: `report:ip:${ip}`, max: 5, windowSec: 3600 }),
  lookupIp: (ip: string) => ({ key: `lookup:ip:${ip}`, max: 30, windowSec: 3600 }),
  trackIp: (ip: string) => ({ key: `track:ip:${ip}`, max: 10, windowSec: 900 }),
  trackRef: (ref: string) => ({ key: `track:ref:${ref}`, max: 5, windowSec: 3600 }),
  staffApi: (userId: string) => ({ key: `staff:${userId}`, max: 600, windowSec: 60 }),
  evidenceDownload: (userId: string) => ({ key: `evdl:${userId}`, max: 30, windowSec: 3600 }),
} satisfies Record<string, (x: string) => Limit>;
