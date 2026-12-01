import { staffRoute, json } from "@/server/http/handler";
import { listAudit } from "@/server/services/admin";

/** GET /api/admin/audit?action=case.&before=<id> → 100 entries per page */
export const GET = staffRoute(
  async ({ req, actor }) => {
    const sp = req.nextUrl.searchParams;
    return json({
      entries: await listAudit(actor, { action: sp.get("action") ?? undefined, before: Number(sp.get("before")) || undefined }),
    });
  },
  { permission: "audit.read" },
);
