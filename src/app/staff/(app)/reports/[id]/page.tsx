import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Callout } from "@/components/ui/callout";
import { Badge } from "@/components/ui/badge";
import { PublicStatus, ScanStatus, Sensitivity } from "@/components/staff/status";
import { requireStaffPage } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { getReport } from "@/server/services/cases";
import { AppError } from "@/server/http/errors";
import { db, schema } from "@/server/db/client";
import { eq } from "drizzle-orm";
import { fmtBytes, fmtDateTime } from "@/lib/format";
import { TriagePanel, DuplicateActions } from "./triage-panel";
import { EvidenceDownload } from "@/components/staff/evidence-download";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaffPage("report.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const r = await getReport(actor, id).catch((e) => {
    if (e instanceof AppError) notFound();
    throw e;
  });
  const categories = await db()
    .select({ code: schema.scamCategories.code, name: schema.scamCategories.nameEn })
    .from(schema.scamCategories)
    .where(eq(schema.scamCategories.isActive, true))
    .orderBy(schema.scamCategories.code);
  return (
    <>
      <PageHeader
        title={<span className="font-mono">{r.reference}</span>}
        lead={`Received ${fmtDateTime(r.createdAt)} · status ${r.status}`}
        actions={<Sensitivity s={r.sensitivity} />}
      />
      {r.sensitivity === "sensitive" ? (
        <Callout tone="warn" className="mb-4" title="Restricted report">
          Handle under the confidential-channel procedure. Contact the reporter only through the method they chose. Do not request
          intimate media.
        </Callout>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Account of events</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              <p className="whitespace-pre-line text-sm leading-relaxed">{r.description}</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-subtle">Incident</dt>
                  <dd>{r.incidentAt ? `${fmtDateTime(r.incidentAt)} (${r.incidentPrecision})` : "unknown"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Amount</dt>
                  <dd>{r.amountLost ? `${r.amountLost} ${r.currency}` : "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Payment</dt>
                  <dd>{r.paymentMethod}</dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Reporter category</dt>
                  <dd>{r.categoryCode ?? "not chosen"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Suggested (keywords)</dt>
                  <dd>
                    {r.suggestedCode ?? "—"} <span className="text-xs text-subtle">decision support</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-subtle">Reporter contact</dt>
                  <dd>
                    {r.reporterContact ?? <span className="text-subtle">anonymous</span>}
                    {r.reporterName ? ` · ${r.reporterName}` : ""}
                  </dd>
                </div>
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Identifiers</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line text-sm">
              {[
                ...r.phones.map((p) => ({ id: p.id, v: p.e164, k: "phone", s: p.publicStatus })),
                ...r.accounts.map((a) => ({ id: a.id, v: `${a.provider} · ${a.number}`, k: "account", s: a.publicStatus })),
              ].map((x) => (
                <li key={x.id} className="flex items-center justify-between px-5 py-2.5">
                  <span className="font-mono text-xs">{x.v}</span>
                  <PublicStatus s={x.s} />
                </li>
              ))}
              {!r.phones.length && !r.accounts.length ? <li className="px-5 py-3 text-muted">None given.</li> : null}
            </ul>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Evidence ({r.files.length})</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line text-sm">
              {r.files.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                  <span className="space-x-2">
                    <Badge>{f.mimeType}</Badge>
                    <span className="text-xs text-muted">
                      {fmtBytes(f.sizeBytes)} · sha256 {f.sha256.slice(0, 12)}…
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <ScanStatus s={f.scanStatus} />
                    {can(actor, "evidence.download") ? <EvidenceDownload id={f.id} /> : null}
                  </span>
                </li>
              ))}
              {!r.files.length ? <li className="px-5 py-3 text-muted">No files.</li> : null}
            </ul>
          </Card>
          {r.messages.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Follow-up from reporter</CardTitle>
              </CardHeader>
              <ul className="divide-y divide-line text-sm">
                {r.messages.map((m) => (
                  <li key={m.id} className="px-5 py-3">
                    <p className="whitespace-pre-line">{m.body}</p>
                    <p className="mt-1 text-xs text-subtle">{fmtDateTime(m.createdAt)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
        <div className="space-y-6">
          {r.caseId ? (
            <Callout tone="info" title="Linked to a case">
              <Link href={`/staff/cases/${r.caseId}`} className="underline">
                Open case
              </Link>
            </Callout>
          ) : can(actor, "report.triage") ? (
            <TriagePanel
              reportId={r.id}
              defaultCategory={r.categoryCode ?? r.suggestedCode ?? ""}
              categories={categories}
              duplicates={r.duplicates.map((d) => ({ id: d.related_report_id, reference: d.reference }))}
            />
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>Possible duplicates</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line text-sm">
              {r.duplicates.map((d) => (
                <li key={d.related_report_id} className="space-y-1.5 px-5 py-3">
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/staff/reports/${d.related_report_id}`}
                      className="font-mono text-xs text-brand-700 hover:underline"
                    >
                      {d.reference}
                    </Link>
                    <Badge tone={d.status === "confirmed" ? "ok" : d.status === "rejected" ? "neutral" : "warn"}>
                      {d.status} · {Number(d.score).toFixed(2)}
                    </Badge>
                  </div>
                  <p className="text-xs text-subtle">{d.reasons.join(", ").replace(/_/g, " ")}</p>
                  {d.status === "suggested" && can(actor, "duplicate.review") ? (
                    <DuplicateActions reportId={r.id} relatedId={d.related_report_id} />
                  ) : null}
                </li>
              ))}
              {!r.duplicates.length ? <li className="px-5 py-3 text-muted">None detected.</li> : null}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
