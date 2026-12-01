import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { json } from "@/server/http/handler";

/** GET /api/health — liveness/readiness for the load balancer. Reveals no versions or internals. */
export async function GET() {
  const ok = await db()
    .execute(sql`SELECT 1`)
    .then(
      () => true,
      () => false,
    );
  return json({ status: ok ? "ok" : "degraded" }, ok ? 200 : 503);
}
