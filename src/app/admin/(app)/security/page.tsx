import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { requireStaffPage } from "@/server/auth/guard";
import { listSecurityEvents } from "@/server/services/admin";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Security events" };
const tone = { low: "neutral", medium: "warn", high: "danger", critical: "danger" } as const;

export default async function SecurityPage() {
  const actor = await requireStaffPage("security.read");
  const events = await listSecurityEvents(actor);
  return (
    <>
      <PageHeader
        title="Security events"
        lead="Failed sign-ins, lockouts, rate-limit hits, permission denials and CSRF failures. High and critical events are also written to the log stream for the SIEM."
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Time</Th>
              <Th>Event</Th>
              <Th>Severity</Th>
              <Th>Details</Th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(e.at)}</Td>
                <Td className="font-mono text-xs">{e.kind}</Td>
                <Td>
                  <Badge tone={tone[e.severity]}>{e.severity}</Badge>
                </Td>
                <Td className="max-w-md truncate font-mono text-xs text-muted">{JSON.stringify(e.details)}</Td>
              </tr>
            ))}
            {!events.length ? (
              <tr>
                <Td colSpan={4} className="py-8 text-center text-muted">
                  No events.
                </Td>
              </tr>
            ) : null}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
