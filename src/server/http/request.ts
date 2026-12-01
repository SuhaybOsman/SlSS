import "server-only";
import { isIP } from "node:net";
import { env } from "../env";
import { keyedHash } from "../security/crypto";

/**
 * Client IP. Forwarded headers are only trusted when TRUST_PROXY_HEADERS=true,
 * i.e. when the app sits behind our own reverse proxy/WAF that overwrites them.
 */
export function clientIp(headers: Headers): string {
  if (env().TRUST_PROXY_HEADERS === "true") {
    const xff = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (xff && isIP(xff)) return xff;
    const real = headers.get("x-real-ip")?.trim();
    if (real && isIP(real)) return real;
  }
  return "0.0.0.0";
}

export const ipHash = (headers: Headers) => keyedHash(clientIp(headers), "ip");

/**
 * CSRF defence layer 1: state-changing requests must come from our own origin.
 * (Layer 2: SameSite=Strict cookies. Layer 3 for staff: per-session token header.)
 */
export function sameOrigin(headers: Headers): boolean {
  const expected = new URL(env().APP_ORIGIN).origin;
  const origin = headers.get("origin");
  if (origin) return origin === expected || isStaffOrigin(origin);
  const site = headers.get("sec-fetch-site");
  return site === "same-origin";
}

function isStaffOrigin(origin: string): boolean {
  const host = env().STAFF_HOST;
  if (!host) return false;
  try {
    const u = new URL(origin);
    return u.host === host && (u.protocol === "https:" || env().NODE_ENV !== "production");
  } catch {
    return false;
  }
}
