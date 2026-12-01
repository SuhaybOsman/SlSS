import { publicRoute, json, parseJson } from "@/server/http/handler";
import { LIMITS } from "@/server/security/rate-limit";
import { lookupPhone } from "@/server/services/lookup";
import { phoneLookupInput } from "@/lib/validation";

/** POST /api/public/lookup/phone { phone } → public status only */
export const POST = publicRoute(
  async ({ req, ipHash }) => {
    const { phone } = await parseJson(req, phoneLookupInput, 1024);
    return json({ phone, ...(await lookupPhone(phone, ipHash)) });
  },
  { limit: LIMITS.lookupIp },
);
