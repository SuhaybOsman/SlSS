import Link from "next/link";
import { Paperclip, Copy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { Sensitivity } from "@/components/staff/status";
import { Badge } from "@/components/ui/badge";
import { requireStaffPage } from "@/server/auth/guard";
import { listReportQueue } from "@/server/services/cases";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Report queue" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const actor = await requireStaffPage("report.read");
  const sp = await searchParams;
  const rows = await listReportQueue(actor, { status: sp.status, q: sp.q });
  return (
    <>
      <PageHeader
        title="Report queue"
        lead="Oldest first. Sensitive reports are listed at the top and only shown to cleared staff."
      />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Select name="status" defaultValue={sp.status ?? "received"} className="w-44" aria-label="Status">
          {["received", "triaged", "linked", "duplicate", "rejected"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Input
          name="q"
          defaultValue={sp.q}
          placeholder="Reference, text or phone"
          className="w-64"
          aria-label="Search"
          maxLength={60}
        />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Reference</Th>
              <Th>Received</Th>
              <Th>Category</Th>
              <Th>Summary</Th>
              <Th>Amount</Th>
              <Th>Signals</Th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-canvas">
                  <Td>
                    <Link
                      href={`/staff/reports/${r.id}`}
                      className="font-mono text-xs font-medium text-brand-700 hover:underline"
                    >
                      {r.reference}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.created_at)}</Td>
                  <Td className="text-xs">
                    {r.category_code ?? <span className="text-subtle">suggested {r.suggested_code ?? "—"}</span>}
                  </Td>
                  <Td className="max-w-md text-xs text-muted">
                    {r.sensitivity === "sensitive" ? (
                      <span className="italic">Restricted content: open to view</span>
                    ) : (
                      `${r.excerpt}…`
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs">{r.amount_lost ? `${r.amount_lost} ${r.currency}` : "—"}</Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      <Sensitivity s={r.sensitivity} />
                      {r.evidence_count ? (
                        <Badge>
                          <Paperclip aria-hidden className="size-3" />
                          {r.evidence_count}
                        </Badge>
                      ) : null}
                      {r.duplicate_count ? (
                        <Badge tone="warn">
                          <Copy aria-hidden className="size-3" />
                          {r.duplicate_count} possible duplicate
                        </Badge>
                      ) : null}
                    </span>
                  </Td>
                </tr>
              ))
            ) : (
              <tr>
                <Td colSpan={6} className="py-8 text-center text-muted">
                  The queue is empty.
                </Td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
