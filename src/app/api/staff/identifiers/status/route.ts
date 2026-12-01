import { staffRoute, json, parseJson } from "@/server/http/handler";
import { setIdentifierPublicStatus } from "@/server/services/cases";
import { identifierStatusInput } from "@/lib/validation";

/** POST /api/staff/identifiers/status { kind, id, status, noteSo?, noteEn? } → what the public checker shows */
export const POST = staffRoute(
  async ({ req, actor }) => {
    await setIdentifierPublicStatus(actor, await parseJson(req, identifierStatusInput));
    return json({ ok: true });
  },
  { permission: "identifier.publish" },
);
