import { staffRoute, json, parseJson } from "@/server/http/handler";
import { setSessionCookie } from "@/server/auth/session";
import { verifyMfa } from "@/server/services/auth";
import { mfaInput } from "@/lib/validation";

/** POST /api/auth/mfa/verify { code } → rotates to a fully authenticated session */
export const POST = staffRoute(
  async ({ req, actor, ipHash }) => {
    const { code } = await parseJson(req, mfaInput, 512);
    const r = await verifyMfa(actor, code, { ipHash, userAgent: req.headers.get("user-agent") });
    await setSessionCookie(r.token, true);
    return json({ next: r.mustChangePassword ? "change_password" : "dashboard" });
  },
  { allowPendingMfa: true },
);
