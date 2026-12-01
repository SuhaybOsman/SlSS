import { staffRoute, json } from "@/server/http/handler";
import { verifyAuditChain } from "@/server/services/admin";

/** POST /api/admin/audit/verify → recomputes the audit hash chain */
export const POST = staffRoute(async ({ actor }) => json(await verifyAuditChain(actor)), { permission: "audit.read" });
