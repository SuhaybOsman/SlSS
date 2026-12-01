import { staffRoute, json, parseJson } from "@/server/http/handler";
import { updateCategory } from "@/server/services/admin";
import { categoryUpdateInput } from "@/lib/validation";

/** PATCH /api/admin/categories/:code { isActive?, addKeyword?, removeKeyword? } */
export const PATCH = staffRoute<{ code: string }>(
  async ({ req, actor, params }) => {
    await updateCategory(actor, params.code, await parseJson(req, categoryUpdateInput));
    return json({ ok: true });
  },
  { permission: "category.manage" },
);
