import { publicRoute, json, parseJson } from "@/server/http/handler";
import { setSessionCookie } from "@/server/auth/session";
import { login } from "@/server/services/auth";
import { loginInput } from "@/lib/validation";

/** POST /api/auth/login { staffId, password } → sets a pending session; next step is MFA */
export const POST = publicRoute(async ({ req, ipHash }) => {
  const input = await parseJson(req, loginInput, 2048);
  const r = await login(input, { ipHash, userAgent: req.headers.get("user-agent") });
  await setSessionCookie(r.token, false);
  return json({ next: r.next });
});
