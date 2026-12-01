import { staffRoute, json, parseJson } from "@/server/http/handler";
import { listSettings, updateSetting } from "@/server/services/admin";
import { settingUpdateInput } from "@/lib/validation";

/** GET /api/admin/settings · PUT { key, value } */
export const GET = staffRoute(async ({ actor }) => json({ settings: await listSettings(actor) }), {
  permission: "settings.manage",
});
export const PUT = staffRoute(
  async ({ req, actor }) => {
    await updateSetting(actor, await parseJson(req, settingUpdateInput));
    return json({ ok: true });
  },
  { permission: "settings.manage" },
);
