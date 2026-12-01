"use client";
import { Button } from "@/components/ui/button";
import { useMutation } from "@/components/staff/staff-context";

export function ReferralDecision({ id }: { id: string }) {
  const { run, busy, error } = useMutation();
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => run(`/api/staff/referrals/${id}`, "POST", { decision: "approve" })}>
          Approve
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => run(`/api/staff/referrals/${id}`, "POST", { decision: "reject" })}
        >
          Reject
        </Button>
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
