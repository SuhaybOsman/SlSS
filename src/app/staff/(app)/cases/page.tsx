import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { CaseStatus, Priority, Sensitivity } from "@/components/staff/status";
import { requireStaffPage } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { listCases } from "@/server/services/cases";
import { fmtDateTime } from "@/lib/format";
import { CASE_STATUSES } from "@/lib/validation";

export const metadata = { title: "Cases" };

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; priority?: string; q?: string; mine?: string }>;
}) {
  const actor = await requireStaffPage(["case.read.assigned", "case.read.all"]);
  const sp = await searchParams;
  const rows = await listCases(actor, {
    status: sp.status || undefined,
    priority: sp.priority || undefined,
    q: sp.q,
    mine: sp.mine === "1",
  });
  return (
    <>
      <PageHeader title="Cases" lead={can(actor, "case.read.all") ? "All cases you supervise." : "Cases assigned to you."} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <Select name="status" defaultValue={sp.status ?? ""} className="w-40" aria-label="Status">
          <option value="">Any status</option>
          {CASE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </Select>
        <Select name="priority" defaultValue={sp.priority ?? ""} className="w-36" aria-label="Priority">
          <option value="">Any priority</option>
          {["critical", "high", "medium", "low"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
        <Input
          name="q"
          defaultValue={sp.q}
          placeholder="Case number or title"
          className="w-56"
          aria-label="Search"
          maxLength={60}
        />
        {can(actor, "case.read.all") ? (
          <label className="flex items-center gap-2 px-2 text-sm">
            <input type="checkbox" name="mine" value="1" defaultChecked={sp.mine === "1"} className="accent-brand-700" /> Only
            mine
          </label>
        ) : null}
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Case</Th>
              <Th>Status</Th>
              <Th>Priority</Th>
              <Th>Category</Th>
              <Th>Reports</Th>
              <Th>Lead</Th>
              <Th>Updated</Th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((c) => (
                <tr key={c.id} className="hover:bg-canvas">
                  <Td>
                    <Link href={`/staff/cases/${c.id}`} className="font-medium hover:text-brand-700">
                      {c.title}
                    </Link>
                    <p className="flex items-center gap-2 text-xs text-subtle">
                      {c.case_number} <Sensitivity s={c.sensitivity} />
                    </p>
                  </Td>
                  <Td>
                    <CaseStatus s={c.status} />
                  </Td>
                  <Td>
                    <Priority p={c.priority} />
                  </Td>
                  <Td className="text-xs">{c.category_code ?? "—"}</Td>
                  <Td className="text-xs tabular-nums">{c.report_count}</Td>
                  <Td className="text-xs">{c.lead ?? "—"}</Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(c.updated_at)}</Td>
                </tr>
              ))
            ) : (
              <tr>
                <Td colSpan={7} className="py-8 text-center text-muted">
                  No cases.
                </Td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
