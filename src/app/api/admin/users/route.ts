import { staffRoute, json, parseJson } from "@/server/http/handler";
import { createUser, listUsers } from "@/server/services/admin";
import { userCreateInput } from "@/lib/validation";

/** GET /api/admin/users · POST /api/admin/users → returns a one-time temporary password */
export const GET = staffRoute(async ({ actor }) => json({ users: await listUsers(actor) }), { permission: "user.manage" });
export const POST = staffRoute(
  async ({ req, actor }) => json(await createUser(actor, await parseJson(req, userCreateInput)), 201),
  { permission: "user.manage" },
);
