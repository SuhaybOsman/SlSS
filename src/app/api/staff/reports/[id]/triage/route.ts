import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { triageReport } from "@/server/services/cases";
import { triageInput, uuid } from "@/lib/validation";

/** POST /api/staff/reports/:id/triage { action: create_case|link_case|mark_duplicate|reject, ... } */
export const POST = staffRoute<{ id: string }>(
  async ({ req, actor, params }) => json(await triageReport(actor, validate(uuid, params.id), await parseJson(req, triageInput))),
  { permission: "report.triage" },
);
