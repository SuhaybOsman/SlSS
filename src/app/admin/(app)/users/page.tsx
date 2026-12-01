import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { requireStaffPage } from "@/server/auth/guard";
import { listUsers } from "@/server/services/admin";
import { fmtDateTime } from "@/lib/format";
import { CreateUser, UserActions } from "./user-actions";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const actor = await requireStaffPage("user.manage");
  const users = await listUsers(actor);
  return (
    <>
      <PageHeader
        title="Users"
        lead="Staff accounts. New accounts receive a one-time temporary password and must enrol two-step verification within 72 hours."
      />
      <CreateUser />
      <Card className="mt-6">
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Roles</Th>
              <Th>Status</Th>
              <Th>2-step</Th>
              <Th>Last sign-in</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <Td>
                  <p className="font-medium">{u.full_name}</p>
                  <p className="font-mono text-xs text-subtle">{u.staff_id}</p>
                </Td>
                <Td>
                  <span className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <Badge key={r} tone="brand">
                        {r}
                      </Badge>
                    ))}
                  </span>
                </Td>
                <Td>
                  <Badge
                    tone={u.status === "active" && !(u.locked_until && new Date(u.locked_until) > new Date()) ? "ok" : "danger"}
                  >
                    {u.locked_until && new Date(u.locked_until) > new Date() ? "temporarily locked" : u.status}
                  </Badge>
                </Td>
                <Td>
                  <Badge tone={u.mfa_enabled ? "ok" : "warn"}>{u.mfa_enabled ? "enrolled" : "pending"}</Badge>
                </Td>
                <Td className="text-xs text-muted">{u.last_login_at ? fmtDateTime(u.last_login_at) : "never"}</Td>
                <Td>
                  {u.id === actor.userId ? (
                    <span className="text-xs text-subtle">you</span>
                  ) : (
                    <UserActions id={u.id} roles={u.roles} status={u.status} />
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
