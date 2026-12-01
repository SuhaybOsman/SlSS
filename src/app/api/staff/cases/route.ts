import { staffRoute, json } from "@/server/http/handler";
import { listCases } from "@/server/services/cases";

/** GET /api/staff/cases?status=&priority=&q=&mine=1 → cases the officer may see */
export const GET = staffRoute(async ({ req, actor }) => {
  const sp = req.nextUrl.searchParams;
  return json({
    cases: await listCases(actor, {
      status: sp.get("status") ?? undefined,
      priority: sp.get("priority") ?? undefined,
      q: sp.get("q") ?? undefined,
      mine: sp.get("mine") === "1",
    }),
  });
});
