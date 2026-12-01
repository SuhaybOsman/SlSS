import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { PublicStatus } from "@/components/staff/status";
import { requireStaffPage } from "@/server/auth/guard";
import { repeatedIdentifiers } from "@/server/services/analytics";
import { fmtDateTime } from "@/lib/format";
import { IdentifierStatusForm } from "../cases/[id]/case-actions";

export const metadata = { title: "Numbers & accounts" };

export default async function IdentifiersPage() {
  const actor = await requireStaffPage("identifier.publish");
  const rows = await repeatedIdentifiers(actor);
  return (
    <>
      <PageHeader
        title="Numbers & accounts"
        lead="Identifiers ranked by number of reports. Setting a public status changes what citizens see in the checker. A count is a risk signal, not proof."
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Identifier</Th>
              <Th>Reports</Th>
              <Th>Last reported</Th>
              <Th>Public status</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">
                  {r.provider ? `${r.provider} · ` : "phone · "}
                  {r.value}
                </Td>
                <Td className="tabular-nums">{r.reports}</Td>
                <Td className="text-xs text-muted">{fmtDateTime(r.last_reported_at)}</Td>
                <Td>
                  <PublicStatus s={r.public_status} />
                </Td>
                <Td className="w-80">
                  <IdentifierStatusForm kind={r.kind as "phone" | "account"} id={r.id} current={r.public_status} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
