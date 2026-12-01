import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../db/client";
import { requirePermission } from "../auth/rbac";
import type { Actor } from "../auth/session";

/**
 * De-identified aggregates for analysts. No narratives, names or raw identifiers.
 * Small counts (< 3) are suppressed to reduce re-identification risk.
 */
export async function trends(actor: Actor, days = 90) {
  requirePermission(actor, "intel.read");
  const d = Math.min(Math.max(days, 7), 365);
  const byCategory = await db().execute<{
    code: string | null;
    name_en: string | null;
    name_so: string | null;
    family: string | null;
    n: number;
    total_lost: string | null;
  }>(sql`
    SELECT coalesce(r.category_code, r.suggested_code) AS code, c.name_en, c.name_so, c.family, count(*)::int AS n,
           sum(r.amount_lost) FILTER (WHERE r.currency = 'USD') AS total_lost
    FROM reports r LEFT JOIN scam_categories c ON c.code = coalesce(r.category_code, r.suggested_code)
    WHERE r.created_at > now() - make_interval(days => ${d}) AND r.status <> 'rejected'
    GROUP BY 1,2,3,4 HAVING count(*) >= 3 ORDER BY n DESC`);
  const byWeek = await db().execute<{ week: string; n: number }>(sql`
    SELECT to_char(date_trunc('week', created_at), 'YYYY-MM-DD') AS week, count(*)::int AS n
    FROM reports WHERE created_at > now() - make_interval(days => ${d}) GROUP BY 1 ORDER BY 1`);
  const byChannel = await db().execute<{ payment_method: string; n: number }>(sql`
    SELECT payment_method::text, count(*)::int AS n FROM reports
    WHERE created_at > now() - make_interval(days => ${d}) GROUP BY 1 HAVING count(*) >= 3 ORDER BY n DESC`);
  const byHour = await db().execute<{ hour: number; n: number }>(sql`
    SELECT extract(hour FROM incident_at AT TIME ZONE 'Africa/Mogadishu')::int AS hour, count(*)::int AS n
    FROM reports WHERE incident_precision = 'exact' AND created_at > now() - make_interval(days => ${d}) GROUP BY 1 ORDER BY 1`);
  const repeatIdentifiers = await db().execute<{ kind: string; reports: number; identifiers: number }>(sql`
    SELECT 'phone' AS kind, n AS reports, count(*)::int AS identifiers FROM (
      SELECT phone_number_id, count(*)::int AS n FROM report_phone_numbers GROUP BY 1) x WHERE n >= 2 GROUP BY n
    UNION ALL
    SELECT 'account', n, count(*)::int FROM (
      SELECT account_id, count(*)::int AS n FROM report_accounts GROUP BY 1) y WHERE n >= 2 GROUP BY n
    ORDER BY 1, 2 DESC`);
  const totals = await db().execute<{
    reports: number;
    cases: number;
    sensitive: number;
    duplicates: number;
    lookups: number;
  }>(sql`
    SELECT (SELECT count(*)::int FROM reports WHERE created_at > now() - make_interval(days => ${d})) AS reports,
           (SELECT count(*)::int FROM cases WHERE created_at > now() - make_interval(days => ${d})) AS cases,
           (SELECT count(*)::int FROM reports WHERE sensitivity = 'sensitive' AND created_at > now() - make_interval(days => ${d})) AS sensitive,
           (SELECT count(*)::int FROM duplicate_links WHERE created_at > now() - make_interval(days => ${d})) AS duplicates,
           (SELECT count(*)::int FROM lookup_queries WHERE at > now() - make_interval(days => ${d})) AS lookups`);
  return {
    days: d,
    totals: totals.rows[0]!,
    byCategory: byCategory.rows,
    byWeek: byWeek.rows,
    byChannel: byChannel.rows,
    byHour: byHour.rows,
    repeatIdentifiers: repeatIdentifiers.rows,
  };
}

/** Identifiers that appear in several reports: candidates for review and public status. */
export async function repeatedIdentifiers(actor: Actor) {
  requirePermission(actor, "identifier.publish");
  const res = await db().execute<{
    kind: string;
    id: string;
    value: string;
    provider: string | null;
    reports: number;
    public_status: string;
    last_reported_at: string;
  }>(sql`
    SELECT 'phone' AS kind, p.id, p.e164 AS value, NULL AS provider, count(rp.report_id)::int AS reports, p.public_status, p.last_reported_at
    FROM phone_numbers p JOIN report_phone_numbers rp ON rp.phone_number_id = p.id
    JOIN reports r ON r.id = rp.report_id AND r.status NOT IN ('rejected')
    GROUP BY p.id
    UNION ALL
    SELECT 'account', m.id, m.account_number, m.provider::text, count(ra.report_id)::int, m.public_status, m.last_reported_at
    FROM mobile_money_accounts m JOIN report_accounts ra ON ra.account_id = m.id
    JOIN reports r ON r.id = ra.report_id AND r.status NOT IN ('rejected')
    GROUP BY m.id
    ORDER BY reports DESC, last_reported_at DESC LIMIT 100`);
  return res.rows;
}
