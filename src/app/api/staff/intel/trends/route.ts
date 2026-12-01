import { staffRoute, json } from "@/server/http/handler";
import { trends } from "@/server/services/analytics";

/** GET /api/staff/intel/trends?days=90 → de-identified aggregates (counts < 3 suppressed) */
export const GET = staffRoute(
  async ({ req, actor }) => json(await trends(actor, Number(req.nextUrl.searchParams.get("days") ?? 90) || 90)),
  { permission: "intel.read" },
);
