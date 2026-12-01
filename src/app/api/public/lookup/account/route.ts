import { publicRoute, json, parseJson } from "@/server/http/handler";
import { LIMITS } from "@/server/security/rate-limit";
import { lookupAccount } from "@/server/services/lookup";
import { accountLookupInput } from "@/lib/validation";

/** POST /api/public/lookup/account { account: { provider, number } } → public status only */
export const POST = publicRoute(
  async ({ req, ipHash }) => {
    const { account } = await parseJson(req, accountLookupInput, 1024);
    return json({ account, ...(await lookupAccount(account.provider, account.number, ipHash)) });
  },
  { limit: LIMITS.lookupIp },
);
