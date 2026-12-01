import { staffRoute, json, validate } from "@/server/http/handler";
import { getReport } from "@/server/services/cases";
import { uuid } from "@/lib/validation";

/** GET /api/staff/reports/:id → full report (decrypted contact), audited */
export const GET = staffRoute<{ id: string }>(
  async ({ actor, params }) => json({ report: await getReport(actor, validate(uuid, params.id)) }),
  { permission: "report.read" },
);
