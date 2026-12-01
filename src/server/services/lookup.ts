import "server-only";
import { and, eq, ne, desc } from "drizzle-orm";
import { db, schema } from "../db/client";
import { keyedHash } from "../security/crypto";
import { analyzeMessage } from "@/lib/message-signals";
import type { MobileMoneyProvider } from "@/lib/identifiers";

/**
 * Public checker. Returns ONLY staff-approved public fields. A number that was
 * reported but not yet reviewed returns the same "no public information"
 * answer as an unknown number, so the endpoint cannot be used to learn who
 * has been reported, and a single malicious report cannot brand someone.
 */
export type PublicLookup = {
  status: "none" | "reported" | "under_review" | "verified_alert";
  noteSo: string | null;
  noteEn: string | null;
  updatedAt: string | null;
};

const NONE: PublicLookup = { status: "none", noteSo: null, noteEn: null, updatedAt: null };

export async function lookupPhone(e164: string, ipHash: string): Promise<PublicLookup> {
  const [row] = await db()
    .select({
      status: schema.phoneNumbers.publicStatus,
      noteSo: schema.phoneNumbers.publicNoteSo,
      noteEn: schema.phoneNumbers.publicNoteEn,
      updatedAt: schema.phoneNumbers.publicUpdatedAt,
    })
    .from(schema.phoneNumbers)
    .where(and(eq(schema.phoneNumbers.e164, e164), ne(schema.phoneNumbers.publicStatus, "none")))
    .limit(1);
  const result: PublicLookup = row ? { ...row, updatedAt: row.updatedAt?.toISOString() ?? null } : NONE;
  await db()
    .insert(schema.lookupQueries)
    .values({ kind: "phone", valueHash: keyedHash(e164, "lookup"), ipHash, result: result.status });
  return result;
}

export async function lookupAccount(provider: MobileMoneyProvider, number: string, ipHash: string): Promise<PublicLookup> {
  const [row] = await db()
    .select({
      status: schema.mobileMoneyAccounts.publicStatus,
      noteSo: schema.mobileMoneyAccounts.publicNoteSo,
      noteEn: schema.mobileMoneyAccounts.publicNoteEn,
      updatedAt: schema.mobileMoneyAccounts.publicUpdatedAt,
    })
    .from(schema.mobileMoneyAccounts)
    .where(
      and(
        eq(schema.mobileMoneyAccounts.provider, provider),
        eq(schema.mobileMoneyAccounts.accountNumber, number),
        ne(schema.mobileMoneyAccounts.publicStatus, "none"),
      ),
    )
    .limit(1);
  const result: PublicLookup = row ? { ...row, updatedAt: row.updatedAt?.toISOString() ?? null } : NONE;
  await db()
    .insert(schema.lookupQueries)
    .values({ kind: "account", valueHash: keyedHash(`${provider}:${number}`, "lookup"), ipHash, result: result.status });
  return result;
}

export async function checkMessage(text: string, ipHash: string) {
  const analysis = analyzeMessage(text);
  await db()
    .insert(schema.lookupQueries)
    .values({ kind: "message", valueHash: keyedHash(text, "lookup"), ipHash });
  return analysis;
}

// ---------------------------------------------------------------- public alerts
export async function publishedAlerts(limit = 20) {
  return db()
    .select({
      slug: schema.alerts.slug,
      titleSo: schema.alerts.titleSo,
      titleEn: schema.alerts.titleEn,
      summarySo: schema.alerts.summarySo,
      summaryEn: schema.alerts.summaryEn,
      severity: schema.alerts.severity,
      categoryCode: schema.alerts.categoryCode,
      publishedAt: schema.alerts.publishedAt,
    })
    .from(schema.alerts)
    .where(eq(schema.alerts.status, "published"))
    .orderBy(desc(schema.alerts.publishedAt))
    .limit(Math.min(limit, 100));
}

export async function publishedAlert(slug: string) {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const [a] = await db()
    .select({
      slug: schema.alerts.slug,
      titleSo: schema.alerts.titleSo,
      titleEn: schema.alerts.titleEn,
      summarySo: schema.alerts.summarySo,
      summaryEn: schema.alerts.summaryEn,
      bodySo: schema.alerts.bodySo,
      bodyEn: schema.alerts.bodyEn,
      adviceSo: schema.alerts.adviceSo,
      adviceEn: schema.alerts.adviceEn,
      severity: schema.alerts.severity,
      categoryCode: schema.alerts.categoryCode,
      publishedAt: schema.alerts.publishedAt,
    })
    .from(schema.alerts)
    .where(and(eq(schema.alerts.slug, slug), eq(schema.alerts.status, "published")))
    .limit(1);
  return a ?? null;
}

export async function publicTaxonomy() {
  const families = await db().select().from(schema.scamFamilies).orderBy(schema.scamFamilies.code);
  const categories = await db()
    .select({
      code: schema.scamCategories.code,
      family: schema.scamCategories.family,
      nameSo: schema.scamCategories.nameSo,
      nameEn: schema.scamCategories.nameEn,
      definitionSo: schema.scamCategories.definitionSo,
      definitionEn: schema.scamCategories.definitionEn,
    })
    .from(schema.scamCategories)
    .where(eq(schema.scamCategories.isActive, true))
    .orderBy(schema.scamCategories.family, schema.scamCategories.code);
  return { families, categories };
}
