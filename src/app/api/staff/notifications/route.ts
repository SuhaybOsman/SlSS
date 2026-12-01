import { staffRoute, json } from "@/server/http/handler";
import { myNotifications } from "@/server/services/cases";

/** GET /api/staff/notifications */
export const GET = staffRoute(async ({ actor }) => json({ notifications: await myNotifications(actor) }));
