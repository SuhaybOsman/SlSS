import { staffRoute, json, parseJson } from "@/server/http/handler";
import { createAlert, listAlertsForStaff } from "@/server/services/alerts";
import { alertInput } from "@/lib/validation";

/** GET /api/staff/alerts · POST /api/staff/alerts (draft) */
export const GET = staffRoute(async ({ actor }) => json({ alerts: await listAlertsForStaff(actor) }));
export const POST = staffRoute(async ({ req, actor }) => json(await createAlert(actor, await parseJson(req, alertInput)), 201), {
  permission: "alert.draft",
});
