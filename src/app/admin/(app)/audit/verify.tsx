"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useMutation } from "@/components/staff/staff-context";

export function VerifyChain() {
  const { run, busy } = useMutation();
  const [r, setR] = useState<{ intact: boolean; firstBrokenId: number | null } | null>(null);
  return (
    <div className="flex items-center gap-2">
      {r ? <Badge tone={r.intact ? "ok" : "danger"}>{r.intact ? "Chain intact" : `Broken at #${r.firstBrokenId}`}</Badge> : null}
      <Button variant="secondary" disabled={busy} onClick={async () => setR(await run("/api/admin/audit/verify", "POST"))}>
        Verify chain
      </Button>
    </div>
  );
}
