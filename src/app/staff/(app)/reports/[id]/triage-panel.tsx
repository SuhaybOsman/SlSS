"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { useMutation } from "@/components/staff/staff-context";

export function TriagePanel({
  reportId,
  defaultCategory,
  categories,
  duplicates,
}: {
  reportId: string;
  defaultCategory: string;
  categories: { code: string; name: string }[];
  duplicates: { id: string; reference: string }[];
}) {
  const { run, busy, error } = useMutation();
  const router = useRouter();
  const [action, setAction] = useState("create_case");
  const [category, setCategory] = useState(defaultCategory);
  const [priority, setPriority] = useState("medium");
  const [caseId, setCaseId] = useState("");
  const [dup, setDup] = useState(duplicates[0]?.id ?? "");
  const [reason, setReason] = useState("");

  const submit = async () => {
    const body: Record<string, unknown> = { action };
    if (action === "create_case") Object.assign(body, { categoryCode: category || undefined, priority });
    if (action === "link_case") body.caseId = caseId.trim();
    if (action === "mark_duplicate") body.duplicateOf = dup;
    if (action === "reject") body.reason = reason;
    const r = await run<{ caseId: string | null }>(`/api/staff/reports/${reportId}/triage`, "POST", body);
    if (r?.caseId) router.push(`/staff/cases/${r.caseId}`);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Triage</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        <Field label="Decision" htmlFor="action">
          <Select id="action" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="create_case">Open a new case</option>
            <option value="link_case">Add to an existing case</option>
            <option value="mark_duplicate" disabled={!duplicates.length}>
              Duplicate of another report
            </option>
            <option value="reject">Reject (not a scam / spam)</option>
          </Select>
        </Field>
        {action === "create_case" ? (
          <>
            <Field label="Category (officer decision)" htmlFor="cat">
              <Select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Unclassified</option>
                {categories.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="prio">
              <Select id="prio" value={priority} onChange={(e) => setPriority(e.target.value)}>
                {["low", "medium", "high", "critical"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
          </>
        ) : null}
        {action === "link_case" ? (
          <Field label="Case ID" htmlFor="caseId" hint="Paste the case's ID from its page address.">
            <Input id="caseId" value={caseId} onChange={(e) => setCaseId(e.target.value)} />
          </Field>
        ) : null}
        {action === "mark_duplicate" ? (
          <Field label="Original report" htmlFor="dup">
            <Select id="dup" value={dup} onChange={(e) => setDup(e.target.value)}>
              {duplicates.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.reference}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {action === "reject" ? (
          <Field label="Reason (recorded)" htmlFor="reason">
            <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </Field>
        ) : null}
        {error ? <Callout tone="danger">{error}</Callout> : null}
        <Button onClick={submit} disabled={busy} className="w-full">
          Apply
        </Button>
      </CardBody>
    </Card>
  );
}

export function DuplicateActions({ reportId, relatedId }: { reportId: string; relatedId: string }) {
  const { run, busy } = useMutation();
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={() =>
          run(`/api/staff/reports/${reportId}/duplicates`, "POST", { relatedReportId: relatedId, decision: "confirmed" })
        }
      >
        Related
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() =>
          run(`/api/staff/reports/${reportId}/duplicates`, "POST", { relatedReportId: relatedId, decision: "rejected" })
        }
      >
        Not related
      </Button>
    </div>
  );
}
