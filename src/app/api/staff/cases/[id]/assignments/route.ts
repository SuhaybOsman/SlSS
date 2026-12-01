import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { assignCase } from "@/server/services/cases";
import { assignInput, uuid } from "@/lib/validation";

/** POST /api/staff/cases/:id/assignments { userId, role: lead|support, remove? } */
export const POST = staffRoute<{ id: string }>(
  async ({ req, actor, params }) => {
    await assignCase(actor, validate(uuid, params.id), await parseJson(req, assignInput));
    return json({ ok: true });
  },
  { permission: "case.assign" },
);
