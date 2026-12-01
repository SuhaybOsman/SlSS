import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { requireStaffPage } from "@/server/auth/guard";
import { listAudit } from "@/server/services/admin";
import { fmtDateTime } from "@/lib/format";
import { VerifyChain } from "./verify";

export const metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; before?: string }> }) {
  const actor = await requireStaffPage("audit.read");
  const sp = await searchParams;
  const rows = await listAudit(actor, { action: sp.action, before: Number(sp.before) || undefined });
  const last = rows.at(-1);
  return (
    <>
      <PageHeader
        title="Audit log"
        lead="Append-only and hash-chained. Each entry's hash covers the previous one, so any edit or deletion is detectable."
        actions={<VerifyChain />}
      />
      <form className="mb-4 flex gap-2" role="search">
        <Input
          name="action"
          defaultValue={sp.action}
          placeholder="Action prefix, e.g. case. or auth."
          className="w-72"
          aria-label="Action prefix"
          maxLength={64}
        />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Time</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Target</Th>
              <Th>Hash</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="text-xs tabular-nums text-subtle">{r.id}</Td>
                <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.at)}</Td>
                <Td className="font-mono text-xs">{r.actor ?? r.actor_type}</Td>
                <Td className="font-mono text-xs">{r.action}</Td>
                <Td className="font-mono text-xs text-muted">
                  {r.target_type ? `${r.target_type}:${r.target_id?.slice(0, 8)}` : "—"}
                </Td>
                <Td className="font-mono text-xs text-subtle">{r.hash.slice(0, 12)}…</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {last && rows.length === 100 ? (
        <Link
          className="mt-4 inline-block text-sm text-brand-700 underline"
          href={`/admin/audit?before=${last.id}${sp.action ? `&action=${encodeURIComponent(sp.action)}` : ""}`}
        >
          Older entries
        </Link>
      ) : null}
    </>
  );
}
