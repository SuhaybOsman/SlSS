import { staffRoute, json } from "@/server/http/handler";
import { listPendingReferrals } from "@/server/services/cases";

/** GET /api/staff/referrals → referrals waiting for a second-person decision */
export const GET = staffRoute(async ({ actor }) => json({ referrals: await listPendingReferrals(actor) }), {
  permission: "referral.approve",
});
