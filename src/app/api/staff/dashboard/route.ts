import { staffRoute, json } from "@/server/http/handler";
import { dashboardCounts } from "@/server/services/cases";

/** GET /api/staff/dashboard → queue counters for the signed-in officer */
export const GET = staffRoute(async ({ actor }) => json(await dashboardCounts(actor)));
