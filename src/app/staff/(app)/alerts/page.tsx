import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { AlertStatus } from "@/components/staff/status";
import { requireStaffPage } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { listAlertsForStaff } from "@/server/services/alerts";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Public alerts" };

export default async function AlertsAdmin() {
  const actor = await requireStaffPage(["alert.draft", "alert.approve"]);
  const rows = await listAlertsForStaff(actor);
  return (
    <>
      <PageHeader
        title="Public alerts"
        lead="Draft → submit → approved and published by a second person. Published text is shown exactly as written (no HTML)."
        actions={
          can(actor, "alert.draft") ? (
            <Link href="/staff/alerts/new" className={buttonVariants({})}>
              <Plus aria-hidden /> New alert
            </Link>
          ) : null
        }
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Title</Th>
              <Th>Status</Th>
              <Th>Severity</Th>
              <Th>Author</Th>
              <Th>Approver</Th>
              <Th>Published</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="hover:bg-canvas">
                <Td>
                  <Link href={`/staff/alerts/${a.id}`} className="font-medium hover:text-brand-700">
                    {a.title_en}
                  </Link>
                  <p className="text-xs text-subtle">{a.title_so}</p>
                </Td>
                <Td>
                  <AlertStatus s={a.status} />
                </Td>
                <Td className="text-xs">{a.severity}</Td>
                <Td className="text-xs">{a.author}</Td>
                <Td className="text-xs">{a.approver ?? "—"}</Td>
                <Td className="whitespace-nowrap text-xs text-muted">{a.published_at ? fmtDateTime(a.published_at) : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
