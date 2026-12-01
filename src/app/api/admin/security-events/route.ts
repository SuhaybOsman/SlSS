import { staffRoute, json } from "@/server/http/handler";
import { listSecurityEvents } from "@/server/services/admin";

/** GET /api/admin/security-events */
export const GET = staffRoute(async ({ actor }) => json({ events: await listSecurityEvents(actor) }), {
  permission: "security.read",
});
