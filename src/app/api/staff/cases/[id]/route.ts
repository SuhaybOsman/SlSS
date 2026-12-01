import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { getCase, updateCase } from "@/server/services/cases";
import { caseUpdateInput, uuid } from "@/lib/validation";

/** GET /api/staff/cases/:id → case file (404 when the officer has no access) */
export const GET = staffRoute<{ id: string }>(async ({ actor, params }) => json(await getCase(actor, validate(uuid, params.id))));

/** PATCH /api/staff/cases/:id { status?, priority?, categoryCode?, secondaryCodes?, reason? } */
export const PATCH = staffRoute<{ id: string }>(
  async ({ req, actor, params }) =>
    json({ case: await updateCase(actor, validate(uuid, params.id), await parseJson(req, caseUpdateInput)) }),
  { permission: "case.update" },
);
