import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { CaseStatus, Priority, PublicStatus, ScanStatus, Sensitivity } from "@/components/staff/status";
import { EvidenceDownload } from "@/components/staff/evidence-download";
import { requireStaffPage } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { assignableStaff, getCase } from "@/server/services/cases";
import { AppError } from "@/server/http/errors";
import { db, schema } from "@/server/db/client";
import { eq } from "drizzle-orm";
import { fmtBytes, fmtDateTime } from "@/lib/format";
import { AssignForm, CaseControls, IdentifierStatusForm, NoteForm, ReferralForm, CustodyButton } from "./case-actions";

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaffPage(["case.read.assigned", "case.read.all"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await getCase(actor, id).catch((e) => {
    if (e instanceof AppError) notFound();
    throw e;
  });
  const c = d.case;
  const staff = can(actor, "case.assign") ? await assignableStaff(actor) : [];
  const categories = await db()
    .select({ code: schema.scamCategories.code, name: schema.scamCategories.nameEn })
    .from(schema.scamCategories)
    .where(eq(schema.scamCategories.isActive, true))
    .orderBy(schema.scamCategories.code);

  return (
    <>
      <PageHeader
        title={c.title}
        lead={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm">{c.caseNumber}</span>
            <CaseStatus s={c.status} />
            <Priority p={c.priority} />
            <Sensitivity s={c.sensitivity} />
            {c.categoryCode ? <Badge tone="brand">{c.categoryCode}</Badge> : null}
          </span>
        }
      />
      {c.sensitivity === "sensitive" ? (
        <Callout tone="warn" className="mb-6" title="Restricted case">
          Need-to-know only. Every view is recorded. Do not copy content outside SLSS.
        </Callout>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Reports ({d.reports.length})</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line">
              {d.reports.map((r) => (
                <li key={r.id} className="space-y-1 px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/staff/reports/${r.id}`}
                      className="font-mono text-xs font-medium text-brand-700 hover:underline"
                    >
                      {r.reference}
                    </Link>
                    <span className="text-xs text-subtle">
                      {fmtDateTime(r.createdAt)} · {r.amountLost ? `${r.amountLost} ${r.currency}` : "no loss"} ·{" "}
                      {r.paymentMethod}
                    </span>
                  </div>
                  <p className="line-clamp-3 text-sm text-muted">{r.description}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Phone numbers & accounts</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line text-sm">
              {d.identifiers.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                  <span>
                    <span className="font-mono text-xs">
                      {x.provider ? `${x.provider} · ` : ""}
                      {x.value}
                    </span>{" "}
                    <span className="text-xs text-subtle">in {x.reports} report(s)</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <PublicStatus s={x.public_status} />
                    {can(actor, "identifier.publish") ? (
                      <IdentifierStatusForm kind={x.kind as "phone" | "account"} id={x.id} current={x.public_status} />
                    ) : null}
                  </span>
                </li>
              ))}
              {!d.identifiers.length ? <li className="px-5 py-3 text-muted">None.</li> : null}
            </ul>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Evidence ({d.files.length})</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line text-sm">
              {d.files.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                  <span className="space-x-2">
                    <Badge>{f.mimeType}</Badge>
                    <span className="text-xs text-muted">
                      {fmtBytes(f.sizeBytes)} · sha256 {f.sha256.slice(0, 16)}… {f.sanitized ? "· metadata removed" : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <ScanStatus s={f.scanStatus} />
                    <CustodyButton id={f.id} />
                    {can(actor, "evidence.download") ? <EvidenceDownload id={f.id} /> : null}
                  </span>
                </li>
              ))}
              {!d.files.length ? <li className="px-5 py-3 text-muted">No files.</li> : null}
            </ul>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Internal notes</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {can(actor, "case.note") ? <NoteForm caseId={c.id} /> : null}
              <ul className="space-y-3">
                {d.notes.map((n) => (
                  <li key={n.id} className="rounded-lg border border-line px-4 py-3 text-sm">
                    <p className="whitespace-pre-line">{n.body}</p>
                    <p className="mt-1 text-xs text-subtle">
                      {n.author} · {fmtDateTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-subtle">Notes cannot be edited or deleted.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Audit history</CardTitle>
            </CardHeader>
            <ul className="max-h-96 divide-y divide-line overflow-y-auto text-xs">
              {d.auditTrail.map((a, i) => (
                <li key={i} className="flex justify-between gap-3 px-5 py-2">
                  <span>
                    <span className="font-mono">{a.action}</span> <span className="text-subtle">{a.target_type}</span>
                  </span>
                  <span className="whitespace-nowrap text-subtle">
                    {a.actor ?? "public"} · {fmtDateTime(a.at)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="space-y-6">
          {can(actor, "case.update") ? (
            <CaseControls
              caseId={c.id}
              status={c.status}
              priority={c.priority}
              category={c.categoryCode ?? ""}
              categories={categories}
            />
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>Assigned officers</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              <ul className="space-y-2 text-sm">
                {d.assignments.map((a) => (
                  <li key={a.userId} className="flex items-center justify-between">
                    <span>
                      {a.name} <span className="text-xs text-subtle">{a.staffId}</span>
                    </span>
                    <Badge tone={a.role === "lead" ? "brand" : "neutral"}>{a.role}</Badge>
                  </li>
                ))}
              </ul>
              {can(actor, "case.assign") ? (
                <AssignForm
                  caseId={c.id}
                  staff={staff.map((s) => ({
                    id: s.id,
                    label: `${s.full_name} (${s.staff_id})`,
                    vault: s.roles.includes("vault_investigator") || s.roles.includes("supervisor"),
                  }))}
                  sensitive={c.sensitivity === "sensitive"}
                  assigned={d.assignments.map((a) => a.userId)}
                />
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Referrals</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              {d.referrals.map((r) => (
                <div key={r.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{r.targetInstitution}</span>
                    <Badge tone={r.status === "approved" ? "ok" : r.status === "rejected" ? "danger" : "warn"}>
                      {r.status.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">{r.purpose}</p>
                </div>
              ))}
              {can(actor, "referral.create") ? <ReferralForm caseId={c.id} /> : null}
              <p className="text-xs text-subtle">
                Referrals need approval by a second officer. No institutional integration is active; approved referrals are
                delivered manually.
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Status history</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line text-xs">
              {d.history.map((h, i) => (
                <li key={i} className="px-5 py-2">
                  {h.from ? `${h.from} → ` : ""}
                  {h.to}{" "}
                  <span className="text-subtle">
                    · {h.by} · {fmtDateTime(h.at)}
                  </span>
                  {h.reason ? <p className="text-muted">{h.reason}</p> : null}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
