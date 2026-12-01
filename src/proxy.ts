import { NextResponse, type NextRequest } from "next/server";

/**
 * Runs before every page request:
 *  1. Generates a per-request CSP nonce (no 'unsafe-inline' scripts).
 *  2. Zone separation: when STAFF_HOST is configured, staff/admin pages and
 *     APIs are served ONLY on that host, and the public host returns 404 for them.
 */
const STAFF_PREFIXES = ["/staff", "/admin", "/api/staff", "/api/admin", "/api/auth"];

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const staffHost = process.env.STAFF_HOST;
  const host = request.headers.get("host") ?? "";
  const isStaffPath = STAFF_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
  if (staffHost) {
    if (isStaffPath && host !== staffHost) return new NextResponse("Not found", { status: 404 });
    if (!isStaffPath && host === staffHost && !path.startsWith("/_next") && !path.startsWith("/brand") && path !== "/") {
      return new NextResponse("Not found", { status: 404 });
    }
  }

  if (path.startsWith("/api/")) return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Dev tooling injects <style> tags without a nonce; production requires the nonce.
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'", // inline style attributes only (no inline <style> or scripts)
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    "worker-src 'self'",
    ...(process.env.APP_ORIGIN?.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (path.startsWith("/staff") || path.startsWith("/admin")) {
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|brand/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
