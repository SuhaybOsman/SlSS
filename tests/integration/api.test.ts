import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as listCasesRoute } from "@/app/api/staff/cases/route";
import { PATCH as patchCase } from "@/app/api/staff/cases/[id]/route";
import { POST as lookupPhoneRoute } from "@/app/api/public/lookup/phone/route";
import { POST as reportRoute } from "@/app/api/public/reports/route";
import { GET as usersRoute } from "@/app/api/admin/users/route";
import { cookieName } from "@/server/auth/session";
import { actorFor, caseByNumber, ids } from "../support/fixtures";

const ORIGIN = "http://localhost:3000";
const ctx = <P>(params: P) => ({ params: Promise.resolve(params) });

function req(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; token?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (init.token) headers.set("cookie", `${cookieName()}=${init.token}`);
  return new NextRequest(new URL(path, ORIGIN), {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

describe("HTTP layer", () => {
  it("staff API requires a session", async () => {
    const res = await listCasesRoute(req("/api/staff/cases"), ctx({}));
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("staff writes require the CSRF token and same origin", async () => {
    const { token, actor } = await actorFor(ids.supervisor);
    const c = await caseByNumber("CID-2026-00003");
    const noToken = await patchCase(
      req(`/api/staff/cases/${c.id}`, { method: "PATCH", body: { priority: "low" }, token, headers: { origin: ORIGIN } }),
      ctx({ id: c.id }),
    );
    expect(noToken.status).toBe(403);
    const crossSite = await patchCase(
      req(`/api/staff/cases/${c.id}`, {
        method: "PATCH",
        body: { priority: "low" },
        token,
        headers: { origin: "https://evil.example", "x-csrf-token": actor.csrfToken },
      }),
      ctx({ id: c.id }),
    );
    expect(crossSite.status).toBe(403);
    const ok = await patchCase(
      req(`/api/staff/cases/${c.id}`, {
        method: "PATCH",
        body: { priority: "low" },
        token,
        headers: { origin: ORIGIN, "x-csrf-token": actor.csrfToken },
      }),
      ctx({ id: c.id }),
    );
    expect(ok.status).toBe(200);
  });

  it("rejects malformed ids and bodies with 422 and no internals", async () => {
    const { token, actor } = await actorFor(ids.supervisor);
    const bad = await patchCase(
      req(`/api/staff/cases/1%20OR%201=1`, {
        method: "PATCH",
        body: { priority: "low" },
        token,
        headers: { origin: ORIGIN, "x-csrf-token": actor.csrfToken },
      }),
      ctx({ id: "1 OR 1=1" }),
    );
    expect(bad.status).toBe(422);
    const body = await bad.json();
    expect(JSON.stringify(body)).not.toMatch(/stack|at \/|node_modules/);
  });

  it("permission checks return 403 for the wrong role", async () => {
    const { token } = await actorFor(ids.investigator);
    expect((await usersRoute(req("/api/admin/users", { token }), ctx({}))).status).toBe(403);
  });

  it("public endpoints block cross-origin posts and wrong content types", async () => {
    const cross = await lookupPhoneRoute(
      req("/api/public/lookup/phone", {
        method: "POST",
        body: { phone: "0634123456" },
        headers: { origin: "https://evil.example" },
      }),
      ctx({}),
    );
    expect(cross.status).toBe(403);
    const ok = await lookupPhoneRoute(
      req("/api/public/lookup/phone", { method: "POST", body: { phone: "0634123456" }, headers: { origin: ORIGIN } }),
      ctx({}),
    );
    expect(ok.status).toBe(200);
    const wrongType = await reportRoute(
      req("/api/public/reports", { method: "POST", body: { a: 1 }, headers: { origin: ORIGIN } }),
      ctx({}),
    );
    expect(wrongType.status).toBe(415);
  });

  it("public lookup is rate limited per client", async () => {
    let last = 200;
    for (let i = 0; i < 35; i++) {
      const r = await lookupPhoneRoute(
        req("/api/public/lookup/phone", { method: "POST", body: { phone: "0634000000" }, headers: { origin: ORIGIN } }),
        ctx({}),
      );
      last = r.status;
    }
    expect(last).toBe(429);
  });
});
