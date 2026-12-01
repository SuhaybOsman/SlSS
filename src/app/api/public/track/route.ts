import { publicRoute, json, parseJson } from "@/server/http/handler";
import { trackReport } from "@/server/services/reports";
import { trackInput } from "@/lib/validation";

/** POST /api/public/track { reference, pin } → coarse status (rate limited per IP and per reference) */
export const POST = publicRoute(async ({ req, ipHash }) => {
  const { reference, pin } = await parseJson(req, trackInput, 1024);
  return json(await trackReport(reference, pin, ipHash));
});
