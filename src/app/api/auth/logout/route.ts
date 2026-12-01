import { staffRoute, json } from "@/server/http/handler";
import { clearSessionCookie } from "@/server/auth/session";
import { logout } from "@/server/services/auth";

/** POST /api/auth/logout */
export const POST = staffRoute(
  async ({ actor }) => {
    await logout(actor);
    await clearSessionCookie();
    return json({ ok: true });
  },
  { allowPendingMfa: true },
);
