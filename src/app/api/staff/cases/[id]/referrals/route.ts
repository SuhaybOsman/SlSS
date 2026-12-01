import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { createReferral } from "@/server/services/cases";
import { referralInput, uuid } from "@/lib/validation";

/** POST /api/staff/cases/:id/referrals { targetInstitution, purpose, legalBasis } → pending second-person approval */
export const POST = staffRoute<{ id: string }>(
  async ({ req, actor, params }) =>
    json(await createReferral(actor, validate(uuid, params.id), await parseJson(req, referralInput)), 201),
  { permission: "referral.create" },
);
