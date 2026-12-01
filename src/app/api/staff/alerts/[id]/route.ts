import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { alertAction, getAlertForStaff, updateAlert } from "@/server/services/alerts";
import { alertActionInput, alertInput, uuid } from "@/lib/validation";

/** GET /api/staff/alerts/:id · PUT (edit draft) · POST { action: submit|approve|retract } */
export const GET = staffRoute<{ id: string }>(async ({ actor, params }) =>
  json({ alert: await getAlertForStaff(actor, validate(uuid, params.id)) }),
);
export const PUT = staffRoute<{ id: string }>(
  async ({ req, actor, params }) => {
    await updateAlert(actor, validate(uuid, params.id), await parseJson(req, alertInput));
    return json({ ok: true });
  },
  { permission: "alert.draft" },
);
export const POST = staffRoute<{ id: string }>(async ({ req, actor, params }) => {
  await alertAction(actor, validate(uuid, params.id), (await parseJson(req, alertActionInput)).action);
  return json({ ok: true });
});
