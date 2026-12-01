import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "../db/client";
import { burnVerifyTime, hashSecret, verifySecret } from "../auth/password";
import { AppError } from "../http/errors";
import { encryptField, generatePin, generateReference, sha256Hex } from "../security/crypto";
import { scanBuffer } from "../security/malware-scan";
import { checkUpload, MAX_FILES, sanitizeImage, type AllowedType } from "../security/upload";
import { evidenceStore } from "../storage/evidence-store";
import { hit, LIMITS } from "../security/rate-limit";
import { CONSENT_VERSION, type ReportInput } from "@/lib/validation";
import { audit } from "./audit";
import { detectDuplicates, isSensitiveFamily, suggestCategory } from "./intel";

export type IncomingFile = { name: string; data: Buffer };

type PreparedFile = {
  key: string;
  type: AllowedType;
  size: number;
  sha256: string;
  storedSha256: string;
  sanitized: boolean;
  scan: Awaited<ReturnType<typeof scanBuffer>>;
  name: string;
};

async function prepareFile(f: IncomingFile): Promise<PreparedFile> {
  const check = checkUpload(f.data);
  if (!check.ok)
    throw new AppError("unsupported_media_type", `File rejected: ${check.reason}`, {
      file: f.name.slice(0, 80),
      reason: check.reason,
    });
  const scan = await scanBuffer(f.data);
  if (scan.status === "infected")
    throw new AppError("unsupported_media_type", "File rejected by the virus scanner", { reason: "infected" });
  let stored = f.data;
  let sanitized = false;
  if (check.type.startsWith("image/")) {
    try {
      const clean = await sanitizeImage(f.data, check.type);
      if (clean) {
        stored = clean;
        sanitized = true;
      }
    } catch {
      throw new AppError("unsupported_media_type", "Image could not be processed", { reason: "corrupt_image" });
    }
  }
  const key = await evidenceStore().put(stored);
  return {
    key,
    type: check.type,
    size: f.data.length,
    sha256: sha256Hex(f.data),
    storedSha256: sha256Hex(stored),
    sanitized,
    scan,
    name: f.name.slice(0, 200),
  };
}

function incidentTimestamp(input: ReportInput): { at: Date | null; precision: string } {
  if (!input.incidentDate) return { at: null, precision: "unknown" };
  if (input.incidentTime) return { at: new Date(`${input.incidentDate}T${input.incidentTime}:00+03:00`), precision: "exact" };
  return { at: new Date(`${input.incidentDate}T12:00:00+03:00`), precision: "day" };
}

export async function submitReport(input: ReportInput, files: IncomingFile[], ctx: { ipHash: string }) {
  if (files.length > MAX_FILES) throw new AppError("validation_failed", `At most ${MAX_FILES} files`);

  const suggestions = await suggestCategory(input.description);
  const top = suggestions[0];
  const chosenSensitive = await isSensitiveFamily(input.categoryCode);
  const sensitive = chosenSensitive || (await isSensitiveFamily(top?.code));
  // Confidential channel: intimate media must never be uploaded (§18 of the architecture doc).
  if (chosenSensitive && files.length > 0) {
    throw new AppError(
      "validation_failed",
      "Please do not upload images or recordings for this type of report. An officer will contact you safely.",
      { reason: "sensitive_no_media" },
    );
  }

  const prepared: PreparedFile[] = [];
  try {
    for (const f of files) prepared.push(await prepareFile(f));
  } catch (e) {
    await Promise.all(prepared.map((p) => evidenceStore().remove(p.key)));
    throw e;
  }

  const pin = generatePin();
  const pinHash = await hashSecret(pin);
  const { at, precision } = incidentTimestamp(input);

  try {
    const result = await db().transaction(async (tx) => {
      let reference = generateReference();
      for (let i = 0; i < 5; i++) {
        const exists = await tx
          .select({ id: schema.reports.id })
          .from(schema.reports)
          .where(eq(schema.reports.reference, reference))
          .limit(1);
        if (!exists.length) break;
        reference = generateReference();
      }
      const [report] = await tx
        .insert(schema.reports)
        .values({
          reference,
          trackingPinHash: pinHash,
          categoryCode: input.categoryCode ?? null,
          suggestedCode: top?.code ?? null,
          description: input.description,
          incidentAt: at,
          incidentPrecision: precision,
          amountLost: input.amountLost !== undefined ? input.amountLost.toFixed(2) : null,
          currency: input.amountLost !== undefined ? (input.currency ?? "USD") : null,
          paymentMethod: input.paymentMethod,
          reporterNameEnc: input.reporterName ? encryptField(input.reporterName, "reporter_name") : null,
          reporterContactEnc: input.reporterContact ? encryptField(input.reporterContact, "reporter_contact") : null,
          consentVersion: CONSENT_VERSION,
          consentAt: new Date(),
          sensitivity: sensitive ? "sensitive" : "standard",
          ipHash: ctx.ipHash,
        })
        .returning({ id: schema.reports.id, reference: schema.reports.reference });
      if (!report) throw new Error("insert failed");

      for (const e164 of [...new Set(input.phoneNumbers)]) {
        const r = await tx.execute<{ id: string }>(sql`
          INSERT INTO phone_numbers (e164) VALUES (${e164})
          ON CONFLICT (e164) DO UPDATE SET last_reported_at = now() RETURNING id`);
        await tx
          .insert(schema.reportPhoneNumbers)
          .values({ reportId: report.id, phoneNumberId: r.rows[0]!.id })
          .onConflictDoNothing();
      }
      const seen = new Set<string>();
      for (const a of input.accounts) {
        const k = `${a.provider}:${a.number}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const r = await tx.execute<{ id: string }>(sql`
          INSERT INTO mobile_money_accounts (provider, account_number) VALUES (${a.provider}, ${a.number})
          ON CONFLICT (provider, account_number) DO UPDATE SET last_reported_at = now() RETURNING id`);
        await tx.insert(schema.reportAccounts).values({ reportId: report.id, accountId: r.rows[0]!.id }).onConflictDoNothing();
      }

      for (const p of prepared) {
        const [ev] = await tx
          .insert(schema.evidence)
          .values({
            reportId: report.id,
            storageKey: p.key,
            originalNameEnc: encryptField(p.name, "evidence_name"),
            mimeType: p.type,
            sizeBytes: p.size,
            sha256: p.sha256,
            storedSha256: p.storedSha256,
            sanitized: p.sanitized,
            scanStatus: p.scan.status,
            scanDetail: p.scan.detail ?? null,
            sensitivity: sensitive ? "sensitive" : "standard",
          })
          .returning({ id: schema.evidence.id });
        await tx
          .insert(schema.evidenceCustody)
          .values({ evidenceId: ev!.id, action: "received", details: { sha256: p.sha256, size: p.size, channel: "web" } });
        await tx
          .insert(schema.evidenceCustody)
          .values({ evidenceId: ev!.id, action: "scanned", details: { result: p.scan.status, sanitized: p.sanitized } });
      }

      await audit(
        {
          actorType: "public",
          action: "report.submitted",
          targetType: "report",
          targetId: report.id,
          ipHash: ctx.ipHash,
          details: { files: prepared.length, sensitive },
        },
        tx,
      );
      return report;
    });

    await detectDuplicates(result.id).catch(() => 0);
    return { reference: result.reference, pin, sensitive };
  } catch (e) {
    await Promise.all(prepared.map((p) => evidenceStore().remove(p.key)));
    throw e;
  }
}

// ---------------------------------------------------------------- tracking
const PUBLIC_STATUS = {
  received: "received",
  triaged: "under_review",
  linked: "under_review",
  duplicate: "merged",
  rejected: "closed",
} as const;

async function verifyTracking(reference: string, pin: string, ipHash: string) {
  const a = await hit(LIMITS.trackIp(ipHash));
  const b = await hit(LIMITS.trackRef(reference));
  if (!a.ok || !b.ok)
    throw new AppError(
      "rate_limited",
      "Too many attempts. Please wait and try again.",
      undefined,
      Math.max(a.retryAfterSec, b.retryAfterSec),
    );
  const [r] = await db().select().from(schema.reports).where(eq(schema.reports.reference, reference)).limit(1);
  if (!r) {
    await burnVerifyTime(pin);
    throw new AppError("not_found", "Reference number or PIN is not correct");
  }
  if (!(await verifySecret(r.trackingPinHash, pin))) throw new AppError("not_found", "Reference number or PIN is not correct");
  return r;
}

export async function trackReport(reference: string, pin: string, ipHash: string) {
  const r = await verifyTracking(reference, pin, ipHash);
  let caseStatus: string | null = null;
  if (r.caseId) {
    const [c] = await db()
      .select({ status: schema.cases.status })
      .from(schema.cases)
      .where(eq(schema.cases.id, r.caseId))
      .limit(1);
    caseStatus = c?.status ?? null;
  }
  const status =
    caseStatus === "closed"
      ? "closed"
      : caseStatus === "referred"
        ? "referred"
        : caseStatus && caseStatus !== "new"
          ? "under_investigation"
          : PUBLIC_STATUS[r.status];
  await audit({ actorType: "public", action: "report.tracked", targetType: "report", targetId: r.id, ipHash });
  // Deliberately minimal: no officer names, notes, or other parties' data.
  return { reference: r.reference, status, submittedAt: r.createdAt.toISOString() };
}

export async function addCitizenMessage(reference: string, pin: string, message: string, ipHash: string) {
  const r = await verifyTracking(reference, pin, ipHash);
  const count = await db().$count(schema.citizenMessages, and(eq(schema.citizenMessages.reportId, r.id)));
  if (count >= 20) throw new AppError("conflict", "Message limit reached for this report. An officer will contact you.");
  await db().insert(schema.citizenMessages).values({ reportId: r.id, body: message });
  await audit({ actorType: "public", action: "report.citizen_message", targetType: "report", targetId: r.id, ipHash });
}
