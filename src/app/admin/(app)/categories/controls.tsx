"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useMutation } from "@/components/staff/staff-context";

export function CategoryControls({ code, active }: { code: string; active: boolean }) {
  const { run, busy, error } = useMutation();
  const [kw, setKw] = useState("");
  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        <Input
          aria-label="Keyword"
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          className="h-8 text-xs"
          placeholder="keyword"
          maxLength={60}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || kw.trim().length < 2}
          onClick={async () => {
            if (await run(`/api/admin/categories/${code}`, "PATCH", { addKeyword: kw })) setKw("");
          }}
        >
          Add
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || kw.trim().length < 2}
          onClick={async () => {
            if (await run(`/api/admin/categories/${code}`, "PATCH", { removeKeyword: kw })) setKw("");
          }}
        >
          Remove
        </Button>
      </div>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => run(`/api/admin/categories/${code}`, "PATCH", { isActive: !active })}
      >
        {active ? "Deactivate" : "Activate"}
      </Button>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
