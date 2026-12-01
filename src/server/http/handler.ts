import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { actorFromToken, cookieName, type Actor } from "../auth/session";
import { requireFullyAuthenticated, requirePermission, type Permission } from "../auth/rbac";
import { hit, LIMITS, type Limit } from "../security/rate-limit";
import { safeEqual } from "../security/crypto";
import { AppError } from "./errors";
import { ipHash, sameOrigin, clientIp } from "./request";
import { securityEvent } from "../services/audit";

type Ctx<P> = {
  req: NextRequest;
  params: P;
  ip: string;
  ipHash: string;
};

type StaffCtx<P> = Ctx<P> & { actor: Actor };

const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { ...NO_STORE, ...headers } });
}

function errorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    const headers: Record<string, string> = {};
    if (err.retryAfterSec) headers["Retry-After"] = String(err.retryAfterSec);
    return json({ error: { code: err.code, message: err.message, details: err.details } }, err.status, headers);
  }
  // Unknown errors: log with an id, return nothing internal to the client.
  const id = randomUUID();
  console.error(JSON.stringify({ level: "error", errorId: id, message: err instanceof Error ? err.message : String(err) }));
  return json({ error: { code: "internal", message: "Something went wrong. Please try again.", errorId: id } }, 500);
}

export async function parseJson<S extends z.ZodType>(req: NextRequest, schema: S, maxBytes = 64 * 1024): Promise<z.infer<S>> {
  const ct = req.headers.get("content-type") ?? "";
  if (!ct.startsWith("application/json")) throw new AppError("unsupported_media_type", "Expected application/json");
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new AppError("payload_too_large");
  const text = await req.text();
  if (text.length > maxBytes) throw new AppError("payload_too_large");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AppError("bad_request", "Invalid JSON");
  }
  return validate(schema, raw);
}

export function validate<S extends z.ZodType>(schema: S, raw: unknown): z.infer<S> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      "validation_failed",
      "Some fields are not valid",
      parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return parsed.data;
}

export async function enforce(limit: Limit): Promise<void> {
  const r = await hit(limit);
  if (!r.ok) throw new AppError("rate_limited", "Too many requests. Please wait and try again.", undefined, r.retryAfterSec);
}

type RouteContext<P> = { params: Promise<P> };

/** Public endpoint: origin check on writes, optional rate limit, uniform errors. */
export function publicRoute<P = Record<string, string>>(
  fn: (ctx: Ctx<P>) => Promise<Response>,
  opts: { limit?: (ip: string) => Limit } = {},
) {
  return async (req: NextRequest, rc: RouteContext<P>) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req.headers)) {
        throw new AppError("forbidden", "Cross-origin request blocked");
      }
      const ip = clientIp(req.headers);
      const ih = ipHash(req.headers);
      if (opts.limit) await enforce(opts.limit(ih));
      return await fn({ req, params: await rc.params, ip, ipHash: ih });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/**
 * Staff endpoint: session + MFA + permission + CSRF token on writes + per-user rate limit.
 * Object-level checks (case access etc.) happen in the service layer.
 */
export function staffRoute<P = Record<string, string>>(
  fn: (ctx: StaffCtx<P>) => Promise<Response>,
  opts: { permission?: Permission; allowPendingMfa?: boolean } = {},
) {
  return async (req: NextRequest, rc: RouteContext<P>) => {
    try {
      const write = req.method !== "GET" && req.method !== "HEAD";
      if (write && !sameOrigin(req.headers)) throw new AppError("forbidden", "Cross-origin request blocked");
      const actor = await actorFromToken(req.cookies.get(cookieName())?.value);
      const ih = ipHash(req.headers);
      if (!actor) throw new AppError("unauthenticated", "Sign in required");
      if (!opts.allowPendingMfa) requireFullyAuthenticated(actor);
      if (write) {
        const token = req.headers.get("x-csrf-token") ?? "";
        if (!safeEqual(token, actor.csrfToken)) {
          await securityEvent("csrf_token_mismatch", "medium", { userId: actor.userId, ipHash: ih });
          throw new AppError("forbidden", "Invalid security token. Reload the page.");
        }
      }
      await enforce(LIMITS.staffApi(actor.userId));
      if (opts.permission) {
        try {
          requirePermission(actor, opts.permission);
        } catch (e) {
          await securityEvent("permission_denied", "low", {
            userId: actor.userId,
            ipHash: ih,
            details: { permission: opts.permission, path: req.nextUrl.pathname },
          });
          throw e;
        }
      }
      return await fn({ req, params: await rc.params, ip: clientIp(req.headers), ipHash: ih, actor });
    } catch (err) {
      return errorResponse(err);
    }
  };
}
