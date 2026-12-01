"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useMutation } from "@/components/staff/staff-context";

export function SettingEditor({ k, value }: { k: string; value: string | number }) {
  const { run, busy, error } = useMutation();
  const [v, setV] = useState(String(value));
  const numeric = typeof value === "number";
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label={k}
        value={v}
        onChange={(e) => setV(e.target.value)}
        className="h-8 w-64 text-xs"
        inputMode={numeric ? "numeric" : "text"}
      />
      <Button
        size="sm"
        variant="secondary"
        disabled={busy || v === String(value)}
        onClick={() => run("/api/admin/settings", "PUT", { key: k, value: numeric ? Number(v) : v })}
      >
        Save
      </Button>
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </div>
  );
}
