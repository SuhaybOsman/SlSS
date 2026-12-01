import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { can } from "@/server/auth/rbac";
import { requireStaffPage } from "@/server/auth/guard";
import { dashboardCounts, listCases, myNotifications } from "@/server/services/cases";
import { CaseStatus, Priority, Sensitivity } from "@/components/staff/status";
import { fmtDateTime } from "@/lib/format";

export default async function StaffHome() {
  const actor = await requireStaffPage();
  if (
    !["report.read", "case.read.assigned", "case.read.all", "intel.read", "alert.draft", "alert.approve"].some((p) =>
      actor.permissions.has(p),
    )
  )
    redirect("/admin");
  const counts = await dashboardCounts(actor);
  const mine = can(actor, "case.read.assigned")
    ? (await listCases(actor, { mine: true })).filter((c) => c.status !== "closed").slice(0, 8)
    : [];
  const notes = await myNotifications(actor);
  const tiles = [
    { label: "New reports", value: counts.new_reports, href: "/staff/reports", show: can(actor, "report.read") },
    {
      label: "Sensitive reports waiting",
      value: counts.sensitive_reports,
      href: "/staff/reports",
      show: can(actor, "case.read.sensitive"),
      danger: true,
    },
    { label: "My open cases", value: counts.my_cases, href: "/staff/cases?mine=1", show: can(actor, "case.read.assigned") },
    {
      label: "Duplicate suggestions",
      value: counts.suggested_duplicates,
      href: "/staff/reports",
      show: can(actor, "duplicate.review"),
    },
    {
      label: "Referrals to approve",
      value: counts.pending_referrals,
      href: "/staff/referrals",
      show: can(actor, "referral.approve"),
    },
    { label: "Alerts to approve", value: counts.pending_alerts, href: "/staff/alerts", show: can(actor, "alert.approve") },
  ].filter((t) => t.show);

  return (
    <>
      <PageHeader title={`Welcome, ${actor.fullName.split(" ")[0]}`} lead="Your queues and assigned work." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className="rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-brand-600"
          >
            <p className="text-sm text-muted">{t.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${t.danger && t.value ? "text-danger" : ""}`}>{t.value}</p>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        {can(actor, "case.read.assigned") ? (
          <Card>
            <CardHeader>
              <CardTitle>My cases</CardTitle>
            </CardHeader>
            <ul className="divide-y divide-line">
              {mine.length ? (
                mine.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <Link href={`/staff/cases/${c.id}`} className="min-w-0">
                      <p className="truncate text-sm font-medium hover:text-brand-700">{c.title}</p>
                      <p className="text-xs text-subtle">{c.case_number}</p>
                    </Link>
                    <span className="flex gap-1.5">
                      <Sensitivity s={c.sensitivity} />
                      <Priority p={c.priority} />
                      <CaseStatus s={c.status} />
                    </span>
                  </li>
                ))
              ) : (
                <li className="px-5 py-4 text-sm text-muted">No open cases assigned to you.</li>
              )}
            </ul>
          </Card>
        ) : null}
        <Card>
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {notes.length ? (
              notes.map((n) => (
                <div key={n.id} className="text-sm">
                  {n.link ? (
                    <Link href={n.link} className="font-medium hover:text-brand-700">
                      {n.title}
                    </Link>
                  ) : (
                    <p className="font-medium">{n.title}</p>
                  )}
                  <p className="text-xs text-subtle">{fmtDateTime(n.createdAt)}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted">Nothing new.</p>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
