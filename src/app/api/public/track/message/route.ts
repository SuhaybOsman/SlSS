import { publicRoute, json, parseJson } from "@/server/http/handler";
import { addCitizenMessage } from "@/server/services/reports";
import { citizenMessageInput } from "@/lib/validation";

/** POST /api/public/track/message { reference, pin, message } → adds information to an existing report */
export const POST = publicRoute(async ({ req, ipHash }) => {
  const { reference, pin, message } = await parseJson(req, citizenMessageInput, 8192);
  await addCitizenMessage(reference, pin, message, ipHash);
  return json({ ok: true }, 201);
});
