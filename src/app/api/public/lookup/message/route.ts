import { publicRoute, json, parseJson } from "@/server/http/handler";
import { LIMITS } from "@/server/security/rate-limit";
import { checkMessage } from "@/server/services/lookup";
import { messageCheckInput } from "@/lib/validation";

/** POST /api/public/lookup/message { message } → rule-based red flags (guidance only) */
export const POST = publicRoute(
  async ({ req, ipHash }) => {
    const { message } = await parseJson(req, messageCheckInput, 8192);
    return json(await checkMessage(message, ipHash));
  },
  { limit: LIMITS.lookupIp },
);
