import { staffRoute, json } from "@/server/http/handler";
import { assignableStaff } from "@/server/services/cases";

/** GET /api/staff/staff → officers who can be assigned to cases */
export const GET = staffRoute(async ({ actor }) => json({ staff: await assignableStaff(actor) }), { permission: "case.assign" });
