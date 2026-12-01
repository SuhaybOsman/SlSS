import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { requireStaffPage } from "@/server/auth/guard";
import { listSettings } from "@/server/services/admin";
import { fmtDateTime } from "@/lib/format";
import { SettingEditor } from "./editor";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const actor = await requireStaffPage("settings.manage");
  const rows = await listSettings(actor);
  return (
    <>
      <PageHeader
        title="Settings"
        lead="Configuration values, versioned and audited. Secrets and keys are never stored or edited here; they come from the secret manager. Note: in this build these values are recorded but not yet read by the running services, which still use the defaults in code (see docs/RISKS.md)."
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Key</Th>
              <Th>Value</Th>
              <Th>Updated</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.key}>
                <Td className="font-mono text-xs">{s.key}</Td>
                <Td>
                  <SettingEditor k={s.key} value={s.value as string | number} />
                </Td>
                <Td className="text-xs text-muted">{fmtDateTime(s.updatedAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
