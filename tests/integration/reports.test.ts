import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/server/db/client";
import { submitReport, trackReport, addCitizenMessage } from "@/server/services/reports";
import { lookupPhone, lookupAccount, publishedAlerts } from "@/server/services/lookup";
import { setIdentifierPublicStatus } from "@/server/services/cases";
import { evidenceStore } from "@/server/storage/evidence-store";
import { reportInput } from "@/lib/validation";
import { AppError } from "@/server/http/errors";
import { actorFor, ids } from "../support/fixtures";

const input = (over: Record<string, unknown> = {}) =>
  reportInput.parse({
    description: "A caller said money was sent to me by mistake and asked me to send it back to his ZAAD. No money arrived.",
    phoneNumbers: ["+252005559001"],
    accounts: [{ provider: "zaad", number: "+252005559001" }],
    amountLost: 25,
    currency: "USD",
    paymentMethod: "zaad",
    reporterName: "Test Reporter",
    reporterContact: "+252005559999",
    consent: true,
    ...over,
  });

describe("public report intake", () => {
  it("stores the report with encrypted personal data, a reference and a hashed PIN", async () => {
    const r = await submitReport(input(), [], { ipHash: "iphash-1" });
    expect(r.reference).toMatch(/^SLSS-\d{4}-[A-HJ-NP-Z2-9]{6}$/);
    expect(r.pin).toMatch(/^\d{6}$/);
    const [row] = await db().select().from(schema.reports).where(eq(schema.reports.reference, r.reference));
    expect(row!.reporterNameEnc).not.toContain("Test Reporter");
    expect(row!.reporterContactEnc).not.toContain("5559999");
    expect(row!.trackingPinHash).toMatch(/^\$argon2id\$/);
    expect(row!.suggestedCode).toBe("T05");
    expect(row!.ipHash).toBe("iphash-1");
  });

  it("detects a duplicate that shares a phone number", async () => {
    const a = await submitReport(
      input({ description: "Received an SMS about money sent by mistake, then a call to return it to ZAAD account." }),
      [],
      { ipHash: "x" },
    );
    const [row] = await db().select().from(schema.reports).where(eq(schema.reports.reference, a.reference));
    const links = await db().select().from(schema.duplicateLinks).where(eq(schema.duplicateLinks.reportId, row!.id));
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]!.reasons).toContain("shared_identifier");
  });

  it("stores evidence encrypted, sanitised and hashed, with a custody chain", async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } })
      .png()
      .toBuffer();
    const r = await submitReport(input(), [{ name: "screenshot.png", data: png }], { ipHash: "x" });
    const [rep] = await db().select().from(schema.reports).where(eq(schema.reports.reference, r.reference));
    const [ev] = await db().select().from(schema.evidence).where(eq(schema.evidence.reportId, rep!.id));
    expect(ev!.mimeType).toBe("image/png");
    expect(ev!.sanitized).toBe(true);
    expect(ev!.originalNameEnc).not.toContain("screenshot");
    expect(ev!.scanStatus).toBe("not_configured");
    const custody = await db()
      .select()
      .from(schema.evidenceCustody)
      .where(eq(schema.evidenceCustody.evidenceId, ev!.id))
      .orderBy(schema.evidenceCustody.id);
    expect(custody.map((c) => c.action)).toEqual(["received", "scanned"]);
    expect(custody[1]!.prevHash).toBe(custody[0]!.hash);
    const stored = await evidenceStore().get(ev!.storageKey);
    expect(stored.subarray(0, 4).toString("latin1")).toBe("\x89PNG");
  });

  it("rejects disguised and dangerous files", async () => {
    const html = Buffer.from("<html><script>alert(1)</script></html>");
    await expect(submitReport(input(), [{ name: "photo.jpg", data: html }], { ipHash: "x" })).rejects.toMatchObject({
      code: "unsupported_media_type",
    });
  });

  it("refuses media on the confidential (F7) channel and marks the report sensitive", async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } })
      .png()
      .toBuffer();
    await expect(
      submitReport(input({ categoryCode: "T26" }), [{ name: "x.png", data: png }], { ipHash: "x" }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    const r = await submitReport(input({ categoryCode: "T26" }), [], { ipHash: "x" });
    expect(r.sensitive).toBe(true);
  });

  it("tracks with the right PIN only, and accepts follow-up information", async () => {
    const r = await submitReport(input(), [], { ipHash: "track" });
    await expect(trackReport(r.reference, "000000" === r.pin ? "111111" : "000000", "track-ip")).rejects.toBeInstanceOf(AppError);
    const t = await trackReport(r.reference, r.pin, "track-ip");
    expect(t).toEqual({ reference: r.reference, status: "received", submittedAt: expect.any(String) });
    expect(Object.keys(t)).not.toContain("description");
    await addCitizenMessage(r.reference, r.pin, "I remembered the caller used a second number.", "track-ip");
  });
});

describe("public / private data separation", () => {
  it("a reported but unreviewed number looks exactly like an unknown number", async () => {
    await submitReport(input({ phoneNumbers: ["+252005558888"] }), [], { ipHash: "x" });
    const reported = await lookupPhone("+252005558888", "ip");
    const unknown = await lookupPhone("+252005550000", "ip");
    expect(reported).toEqual(unknown);
    expect(reported.status).toBe("none");
  });

  it("shows only staff-approved public fields after review", async () => {
    const [p] = await db().select().from(schema.phoneNumbers).where(eq(schema.phoneNumbers.e164, "+252005558888"));
    const { actor } = await actorFor(ids.supervisor);
    await setIdentifierPublicStatus(actor, {
      kind: "phone",
      id: p!.id,
      status: "under_review",
      noteEn: "Under review.",
      noteSo: "Waa la eegayaa.",
    });
    const r = await lookupPhone("+252005558888", "ip");
    expect(r.status).toBe("under_review");
    expect(Object.keys(r).sort()).toEqual(["noteEn", "noteSo", "status", "updatedAt"]);
  });

  it("seeded verified account is visible to the checker", async () => {
    expect((await lookupAccount("zaad", "+252005550101", "ip")).status).toBe("verified_alert");
  });

  it("logs lookups as keyed hashes, never raw numbers", async () => {
    await lookupPhone("+252005557777", "ip");
    const res = await db().execute(sql`SELECT count(*)::int AS n FROM lookup_queries WHERE value_hash LIKE '%5557777%'`);
    expect((res.rows[0] as { n: number }).n).toBe(0);
  });

  it("public alert listing exposes only published alerts and no author fields", async () => {
    const a = await publishedAlerts(50);
    expect(a.length).toBeGreaterThanOrEqual(3);
    expect(a.map((x) => x.slug)).not.toContain("otp-code-theft-calls"); // pending approval
    expect(Object.keys(a[0]!)).not.toContain("createdBy");
  });
});
