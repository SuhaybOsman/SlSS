"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useMutation } from "@/components/staff/staff-context";

type Values = {
  titleSo: string;
  titleEn: string;
  summarySo: string;
  summaryEn: string;
  bodySo: string;
  bodyEn: string;
  adviceSo: string;
  adviceEn: string;
  categoryCode: string;
  severity: string;
};
const EMPTY: Values = {
  titleSo: "",
  titleEn: "",
  summarySo: "",
  summaryEn: "",
  bodySo: "",
  bodyEn: "",
  adviceSo: "",
  adviceEn: "",
  categoryCode: "",
  severity: "warning",
};

export function AlertEditor({
  categories,
  initial,
}: {
  categories: { code: string; name: string }[];
  initial?: Values & { id: string };
}) {
  const [v, setV] = useState<Values>(initial ?? EMPTY);
  const { run, busy, error } = useMutation();
  const router = useRouter();
  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const save = async () => {
    const body = { ...v, categoryCode: v.categoryCode || undefined };
    if (initial) await run(`/api/staff/alerts/${initial.id}`, "PUT", body);
    else {
      const r = await run<{ id: string }>("/api/staff/alerts", "POST", body);
      if (r) router.push(`/staff/alerts/${r.id}`);
    }
  };
  return (
    <Card>
      <CardBody className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Severity" htmlFor="severity">
            <Select id="severity" value={v.severity} onChange={set("severity")}>
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="critical">critical</option>
            </Select>
          </Field>
          <Field label="Category" htmlFor="cat">
            <Select id="cat" value={v.categoryCode} onChange={set("categoryCode")}>
              <option value="">—</option>
              {categories.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {(["So", "En"] as const).map((L) => (
            <div key={L} className="space-y-4">
              <p className="text-xs font-medium uppercase tracking-wide text-subtle">{L === "So" ? "Soomaali" : "English"}</p>
              <Field label="Title" htmlFor={`title${L}`}>
                <Input id={`title${L}`} value={v[`title${L}`]} onChange={set(`title${L}`)} maxLength={160} />
              </Field>
              <Field label="Summary" htmlFor={`summary${L}`}>
                <Textarea id={`summary${L}`} rows={2} value={v[`summary${L}`]} onChange={set(`summary${L}`)} maxLength={400} />
              </Field>
              <Field label="Body" htmlFor={`body${L}`}>
                <Textarea id={`body${L}`} rows={7} value={v[`body${L}`]} onChange={set(`body${L}`)} maxLength={8000} />
              </Field>
              <Field label="What to do" htmlFor={`advice${L}`}>
                <Textarea id={`advice${L}`} rows={3} value={v[`advice${L}`]} onChange={set(`advice${L}`)} maxLength={2000} />
              </Field>
            </div>
          ))}
        </div>
        {error ? <Callout tone="danger">{error}</Callout> : null}
        <Button disabled={busy} onClick={save}>
          Save draft
        </Button>
      </CardBody>
    </Card>
  );
}

export function AlertWorkflow({
  id,
  canSubmit,
  canApprove,
  canRetract,
}: {
  id: string;
  status: string;
  canSubmit: boolean;
  canApprove: boolean;
  canRetract: boolean;
}) {
  const { run, busy, error } = useMutation();
  if (!canSubmit && !canApprove && !canRetract) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      {canSubmit ? (
        <Button variant="secondary" disabled={busy} onClick={() => run(`/api/staff/alerts/${id}`, "POST", { action: "submit" })}>
          Submit for approval
        </Button>
      ) : null}
      {canApprove ? (
        <Button disabled={busy} onClick={() => run(`/api/staff/alerts/${id}`, "POST", { action: "approve" })}>
          Approve and publish
        </Button>
      ) : null}
      {canRetract ? (
        <Button variant="danger" disabled={busy} onClick={() => run(`/api/staff/alerts/${id}`, "POST", { action: "retract" })}>
          Retract
        </Button>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
