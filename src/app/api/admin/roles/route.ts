import { z } from "zod";
import { staffRoute, json, parseJson } from "@/server/http/handler";
import { rolesWithPermissions, toggleRolePermission } from "@/server/services/admin";

const toggle = z.object({
  roleCode: z.string().regex(/^[a-z_]{3,32}$/),
  permissionCode: z.string().regex(/^[a-z_.]{3,64}$/),
  enabled: z.boolean(),
});

/** GET /api/admin/roles · POST { roleCode, permissionCode, enabled } */
export const GET = staffRoute(async ({ actor }) => json(await rolesWithPermissions(actor)), { permission: "user.manage" });
export const POST = staffRoute(
  async ({ req, actor }) => {
    const t = await parseJson(req, toggle);
    await toggleRolePermission(actor, t.roleCode, t.permissionCode, t.enabled);
    return json({ ok: true });
  },
  { permission: "role.manage" },
);
