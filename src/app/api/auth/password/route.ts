import { staffRoute, json, parseJson } from "@/server/http/handler";
import { clearSessionCookie } from "@/server/auth/session";
import { changePassword } from "@/server/services/auth";
import { passwordChangeInput } from "@/lib/validation";

/** POST /api/auth/password { currentPassword, newPassword } → signs out all sessions */
export const POST = staffRoute(async ({ req, actor }) => {
  const { currentPassword, newPassword } = await parseJson(req, passwordChangeInput, 1024);
  await changePassword(actor, currentPassword, newPassword);
  await clearSessionCookie();
  return json({ next: "login" });
});
