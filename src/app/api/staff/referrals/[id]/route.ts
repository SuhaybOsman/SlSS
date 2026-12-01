import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { decideReferral } from "@/server/services/cases";
import { referralDecisionInput, uuid } from "@/lib/validation";

/** POST /api/staff/referrals/:id { decision: approve|reject } — requester cannot approve their own */
export const POST = staffRoute<{ id: string }>(
  async ({ req, actor, params }) => {
    await decideReferral(actor, validate(uuid, params.id), (await parseJson(req, referralDecisionInput)).decision);
    return json({ ok: true });
  },
  { permission: "referral.approve" },
);
