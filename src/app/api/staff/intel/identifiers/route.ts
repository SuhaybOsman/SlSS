import { staffRoute, json } from "@/server/http/handler";
import { repeatedIdentifiers } from "@/server/services/analytics";

/** GET /api/staff/intel/identifiers → numbers/accounts seen in several reports (review candidates) */
export const GET = staffRoute(async ({ actor }) => json({ identifiers: await repeatedIdentifiers(actor) }), {
  permission: "identifier.publish",
});
