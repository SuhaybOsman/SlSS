import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { requireStaffPage } from "@/server/auth/guard";
import { trends } from "@/server/services/analytics";

export const metadata = { title: "Intelligence" };

export default async function IntelPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const actor = await requireStaffPage("intel.read");
  const days = Number((await searchParams).days ?? 90) || 90;
  const t = await trends(actor, days);
  const tiles = [
    ["Reports", t.totals.reports],
    ["Cases opened", t.totals.cases],
    ["Sensitive reports", t.totals.sensitive],
    ["Duplicate suggestions", t.totals.duplicates],
    ["Public checks", t.totals.lookups],
  ] as const;
  return (
    <>
      <PageHeader
        title="Intelligence"
        lead={`De-identified trends for the last ${t.days} days. Groups with fewer than 3 reports are hidden.`}
      />
      <Callout tone="info" className="mb-6">
        Signals here support human analysis. They do not identify offenders and must not be used on their own to accuse anyone.
      </Callout>
      <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([l, v]) => (
          <div key={l} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <p className="text-xs text-muted">{l}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>By category</CardTitle>
          </CardHeader>
          <Table>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th className="text-right">Reports</Th>
                <Th className="text-right">USD lost</Th>
              </tr>
            </thead>
            <tbody>
              {t.byCategory.map((r) => (
                <tr key={r.code ?? "none"}>
                  <Td>
                    {r.code ?? "Unclassified"} <span className="text-xs text-muted">{r.name_en}</span>
                  </Td>
                  <Td className="text-right tabular-nums">{r.n}</Td>
                  <Td className="text-right tabular-nums">{r.total_lost ? Number(r.total_lost).toLocaleString() : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>By payment channel</CardTitle>
          </CardHeader>
          <Table>
            <thead>
              <tr>
                <Th>Channel</Th>
                <Th className="text-right">Reports</Th>
              </tr>
            </thead>
            <tbody>
              {t.byChannel.map((r) => (
                <tr key={r.payment_method}>
                  <Td>{r.payment_method}</Td>
                  <Td className="text-right tabular-nums">{r.n}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Weekly volume</CardTitle>
          </CardHeader>
          <Table>
            <thead>
              <tr>
                <Th>Week starting</Th>
                <Th className="text-right">Reports</Th>
              </tr>
            </thead>
            <tbody>
              {t.byWeek.map((r) => (
                <tr key={r.week}>
                  <Td>{r.week}</Td>
                  <Td className="text-right tabular-nums">{r.n}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Repeat identifiers</CardTitle>
          </CardHeader>
          <CardBody className="text-sm text-muted">Phone numbers or accounts that appear in more than one report.</CardBody>
          <Table>
            <thead>
              <tr>
                <Th>Kind</Th>
                <Th className="text-right">Reports each</Th>
                <Th className="text-right">Identifiers</Th>
              </tr>
            </thead>
            <tbody>
              {t.repeatIdentifiers.map((r, i) => (
                <tr key={i}>
                  <Td>{r.kind}</Td>
                  <Td className="text-right tabular-nums">{r.reports}</Td>
                  <Td className="text-right tabular-nums">{r.identifiers}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Time of day (East Africa Time, exact times only)</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-wrap gap-2 text-xs">
            {t.byHour.length ? (
              t.byHour.map((h) => (
                <span key={h.hour} className="rounded bg-canvas px-2 py-1 tabular-nums">
                  {String(h.hour).padStart(2, "0")}:00 · {h.n}
                </span>
              ))
            ) : (
              <span className="text-muted">Not enough data.</span>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
