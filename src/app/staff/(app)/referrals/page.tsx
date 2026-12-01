import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { Sensitivity } from "@/components/staff/status";
import { requireStaffPage } from "@/server/auth/guard";
import { listPendingReferrals } from "@/server/services/cases";
import { fmtDateTime } from "@/lib/format";
import { ReferralDecision } from "./decision";

export const metadata = { title: "Referral approvals" };

export default async function ReferralsPage() {
  const actor = await requireStaffPage("referral.approve");
  const rows = await listPendingReferrals(actor);
  return (
    <>
      <PageHeader title="Referral approvals" lead="Second-person approval. You cannot approve a referral you requested." />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Case</Th>
              <Th>Institution</Th>
              <Th>Purpose & legal basis</Th>
              <Th>Requested</Th>
              <Th>Decision</Th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <Link href={`/staff/cases/${r.case_id}`} className="font-mono text-xs text-brand-700 hover:underline">
                      {r.case_number}
                    </Link>{" "}
                    <Sensitivity s={r.sensitivity} />
                  </Td>
                  <Td className="text-sm">{r.target_institution}</Td>
                  <Td className="max-w-md text-xs text-muted">
                    <p>{r.purpose}</p>
                    <p className="mt-1 italic">{r.legal_basis}</p>
                  </Td>
                  <Td className="whitespace-nowrap text-xs">
                    {r.requester}
                    <br />
                    <span className="text-subtle">{fmtDateTime(r.created_at)}</span>
                  </Td>
                  <Td>
                    {r.requested_by === actor.userId ? (
                      <span className="text-xs text-subtle">Your request</span>
                    ) : (
                      <ReferralDecision id={r.id} />
                    )}
                  </Td>
                </tr>
              ))
            ) : (
              <tr>
                <Td colSpan={5} className="py-8 text-center text-muted">
                  Nothing waiting.
                </Td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
