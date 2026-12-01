import { staffRoute, json, parseJson, validate } from "@/server/http/handler";
import { addNote } from "@/server/services/cases";
import { noteInput, uuid } from "@/lib/validation";

/** POST /api/staff/cases/:id/notes { body } → append-only internal note */
export const POST = staffRoute<{ id: string }>(
  async ({ req, actor, params }) =>
    json(await addNote(actor, validate(uuid, params.id), (await parseJson(req, noteInput)).body), 201),
  { permission: "case.note" },
);
