import { staffRoute, json, validate } from "@/server/http/handler";
import { evidenceCustodyLog } from "@/server/services/cases";
import { uuid } from "@/lib/validation";

/** GET /api/staff/evidence/:id/custody → hash-chained custody log */
export const GET = staffRoute<{ id: string }>(
  async ({ actor, params }) => json({ custody: await evidenceCustodyLog(actor, validate(uuid, params.id)) }),
  { permission: "evidence.view" },
);
