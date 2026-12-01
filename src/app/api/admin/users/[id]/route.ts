import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { updateUser } from "@/server/services/admin";
import { userUpdateInput, uuid } from "@/lib/validation";

/** PATCH /api/admin/users/:id { action: lock|unlock|disable|reset_mfa|set_roles|revoke_sessions, roles? } */
export const PATCH = staffRoute<{ id: string }>(
  async ({ req, actor, params }) => {
    await updateUser(actor, validate(uuid, params.id), await parseJson(req, userUpdateInput));
    return json({ ok: true });
  },
  { permission: "user.manage" },
);
