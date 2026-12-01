"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { useMutation } from "@/components/staff/staff-context";

const ROLES = ["investigator", "vault_investigator", "supervisor", "analyst", "admin", "auditor"] as const;

export function CreateUser() {
  const { run, busy, error } = useMutation();
  const [v, setV] = useState({ staffId: "", fullName: "", email: "" });
  const [roles, setRoles] = useState<string[]>(["investigator"]);
  const [created, setCreated] = useState<{ tempPassword: string; staffId: string } | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Create staff account</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Staff ID" htmlFor="sid">
            <Input
              id="sid"
              value={v.staffId}
              onChange={(e) => setV({ ...v, staffId: e.target.value.toUpperCase() })}
              maxLength={32}
            />
          </Field>
          <Field label="Full name" htmlFor="fn">
            <Input id="fn" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} maxLength={120} />
          </Field>
          <Field label="Work email" htmlFor="em" optionalLabel="optional">
            <Input id="em" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
          </Field>
        </div>
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="mb-2 text-sm font-medium">Roles</legend>
          {ROLES.map((r) => (
            <label key={r} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-brand-700"
                checked={roles.includes(r)}
                onChange={(e) => setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))}
              />
              {r}
            </label>
          ))}
        </fieldset>
        {error ? <Callout tone="danger">{error}</Callout> : null}
        <Button
          disabled={busy}
          onClick={async () => {
            const r = await run<{ tempPassword: string }>("/api/admin/users", "POST", {
              staffId: v.staffId,
              fullName: v.fullName,
              email: v.email || undefined,
              roles,
            });
            if (r) {
              setCreated({ tempPassword: r.tempPassword, staffId: v.staffId });
              setV({ staffId: "", fullName: "", email: "" });
            }
          }}
        >
          Create account
        </Button>
        {created ? (
          <Callout tone="ok" title={`Account ${created.staffId} created`}>
            Temporary password (shown once, hand over in person):{" "}
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono">{created.tempPassword}</code>
          </Callout>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function UserActions({ id, roles, status }: { id: string; roles: string[]; status: string }) {
  const { run, busy, error } = useMutation();
  const [action, setAction] = useState("lock");
  const [newRoles, setNewRoles] = useState(roles.join(","));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label="Action" value={action} onChange={(e) => setAction(e.target.value)} className="h-8 w-40 text-xs">
        {status === "active" ? <option value="lock">Lock</option> : <option value="unlock">Unlock</option>}
        <option value="unlock">Clear lockout</option>
        <option value="reset_mfa">Reset 2-step</option>
        <option value="revoke_sessions">Sign out everywhere</option>
        <option value="set_roles">Set roles…</option>
        <option value="disable">Disable</option>
      </Select>
      {action === "set_roles" ? (
        <Input
          aria-label="Roles (comma separated)"
          value={newRoles}
          onChange={(e) => setNewRoles(e.target.value)}
          className="h-8 w-56 text-xs"
        />
      ) : null}
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={() =>
          run(`/api/admin/users/${id}`, "PATCH", {
            action,
            roles:
              action === "set_roles"
                ? newRoles
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)
                : undefined,
          })
        }
      >
        Apply
      </Button>
      {error ? <p className="basis-full text-xs text-danger">{error}</p> : null}
    </div>
  );
}
