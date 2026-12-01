import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { reviewDuplicate } from "@/server/services/cases";
import { duplicateReviewInput, uuid } from "@/lib/validation";

/** POST /api/staff/reports/:id/duplicates { relatedReportId, decision: confirmed|rejected } */
export const POST = staffRoute<{ id: string }>(
  async ({ req, actor, params }) => {
    const input = await parseJson(req, duplicateReviewInput);
    await reviewDuplicate(actor, validate(uuid, params.id), input.relatedReportId, input.decision);
    return json({ ok: true });
  },
  { permission: "duplicate.review" },
);
