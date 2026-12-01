import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../db/client";
import type { Tx } from "./audit";

/** Keyword suggestion via the database function (taxonomy is admin-editable). */
export async function suggestCategory(text: string, tx?: Tx): Promise<{ code: string; family: string; score: number }[]> {
  const res = await (tx ?? db()).execute<{ code: string; family: string; score: string }>(
    sql`SELECT * FROM suggest_scam_category(${text})`,
  );
  return res.rows.map((r) => ({ code: r.code, family: r.family, score: Number(r.score) }));
}

export async function isSensitiveFamily(code: string | undefined | null, tx?: Tx): Promise<boolean> {
  if (!code) return false;
  const res = await (tx ?? db()).execute<{ sensitive: boolean }>(sql`
    SELECT f.sensitive FROM scam_categories c JOIN scam_families f ON f.code = c.family WHERE c.code = ${code}`);
  return res.rows[0]?.sensitive ?? false;
}

/**
 * Duplicate / related-report detection. Signals (each adds to the score):
 *  - shares a phone number or account with an earlier report      (+0.5)
 *  - description trigram similarity >= 0.35                         (+ similarity * 0.4)
 *  - same amount within 7 days of each other                        (+0.15)
 * Results are suggestions for an officer to confirm or reject.
 */
export async function detectDuplicates(reportId: string, tx?: Tx): Promise<number> {
  const res = await (tx ?? db()).execute(sql`
    WITH me AS (SELECT * FROM reports WHERE id = ${reportId}),
    shared AS (
      SELECT r2.report_id AS rid FROM report_phone_numbers r1
        JOIN report_phone_numbers r2 ON r2.phone_number_id = r1.phone_number_id AND r2.report_id <> r1.report_id
        WHERE r1.report_id = ${reportId}
      UNION
      SELECT a2.report_id FROM report_accounts a1
        JOIN report_accounts a2 ON a2.account_id = a1.account_id AND a2.report_id <> a1.report_id
        WHERE a1.report_id = ${reportId}
    ),
    candidates AS (
      SELECT o.id,
        (o.id IN (SELECT rid FROM shared)) AS shares_identifier,
        similarity(o.description, me.description) AS sim,
        (o.amount_lost IS NOT NULL AND o.amount_lost = me.amount_lost AND o.currency = me.currency
          AND abs(extract(epoch FROM (coalesce(o.incident_at, o.created_at) - coalesce(me.incident_at, me.created_at)))) < 7*86400) AS same_amount
      FROM reports o, me
      WHERE o.id <> me.id AND o.created_at > now() - interval '180 days'
        AND (o.id IN (SELECT rid FROM shared) OR o.description % me.description)
      LIMIT 200
    ),
    scored AS (
      SELECT id,
        least(1, (CASE WHEN shares_identifier THEN 0.5 ELSE 0 END)
               + (CASE WHEN sim >= 0.35 THEN sim * 0.4 ELSE 0 END)
               + (CASE WHEN same_amount THEN 0.15 ELSE 0 END)) AS score,
        array_remove(ARRAY[
          CASE WHEN shares_identifier THEN 'shared_identifier' END,
          CASE WHEN sim >= 0.35 THEN 'similar_description' END,
          CASE WHEN same_amount THEN 'same_amount_and_time' END], NULL) AS reasons
      FROM candidates
    )
    INSERT INTO duplicate_links (report_id, related_report_id, score, reasons)
    SELECT ${reportId}, id, round(score::numeric, 3), to_jsonb(reasons) FROM scored WHERE score >= 0.3
    ON CONFLICT DO NOTHING`);
  return res.rowCount ?? 0;
}
