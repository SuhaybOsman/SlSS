import { staffRoute, json } from "@/server/http/handler";
import { listReportQueue } from "@/server/services/cases";

/** GET /api/staff/reports?status=received&q= → report queue (sensitive reports only for cleared staff) */
export const GET = staffRoute(
  async ({ req, actor }) => {
    const sp = req.nextUrl.searchParams;
    return json({
      reports: await listReportQueue(actor, { status: sp.get("status") ?? undefined, q: sp.get("q") ?? undefined }),
    });
  },
  { permission: "report.read" },
);
