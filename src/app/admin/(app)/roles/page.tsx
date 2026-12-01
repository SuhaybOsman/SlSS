import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { requireStaffPage } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { rolesWithPermissions } from "@/server/services/admin";
import { PermissionToggle } from "./toggle";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  const actor = await requireStaffPage("user.manage");
  const { roles, permissions, links } = await rolesWithPermissions(actor);
  const has = new Set(links.map((l) => `${l.roleCode}:${l.permissionCode}`));
  const editable = can(actor, "role.manage");
  return (
    <>
      <PageHeader
        title="Roles & permissions"
        lead="Least privilege. Administrators can never be given case-content permissions. Every change is audited."
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Permission</Th>
              {roles.map((r) => (
                <Th key={r.code} className="text-center">
                  {r.code.replace("_", " ")}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {permissions.map((p) => (
              <tr key={p.code}>
                <Td>
                  <p className="font-mono text-xs">{p.code}</p>
                  <p className="text-xs text-muted">{p.description}</p>
                </Td>
                {roles.map((r) => (
                  <Td key={r.code} className="text-center">
                    <PermissionToggle
                      role={r.code}
                      permission={p.code}
                      enabled={has.has(`${r.code}:${p.code}`)}
                      disabled={!editable || (r.code === "admin" && /^(case|evidence|report)\./.test(p.code))}
                    />
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
