import { staffRoute, json } from "@/server/http/handler";
import { systemHealth } from "@/server/services/admin";

/** GET /api/admin/health → internal health and security counters */
export const GET = staffRoute(async ({ actor }) => json(await systemHealth(actor)), { permission: "security.read" });
