"use client";
import { useMutation } from "@/components/staff/staff-context";

export function PermissionToggle({
  role,
  permission,
  enabled,
  disabled,
}: {
  role: string;
  permission: string;
  enabled: boolean;
  disabled: boolean;
}) {
  const { run, busy } = useMutation();
  return (
    <input
      type="checkbox"
      aria-label={`${role} ${permission}`}
      className="size-4 accent-brand-700"
      checked={enabled}
      disabled={disabled || busy}
      onChange={(e) => run("/api/admin/roles", "POST", { roleCode: role, permissionCode: permission, enabled: e.target.checked })}
    />
  );
}
