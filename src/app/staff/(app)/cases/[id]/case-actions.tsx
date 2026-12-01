"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useMutation, useStaff } from "@/components/staff/staff-context";
import { api } from "@/lib/api-client";
import { CASE_STATUSES } from "@/lib/validation";

export function CaseControls({
  caseId,
  status,
  priority,
  category,
  categories,
}: {
  caseId: string;
  status: string;
  priority: string;
  category: string;
  categories: { code: string; name: string }[];
}) {
  const { run, busy, error } = useMutation();
  const [s, setS] = useState(status);
  const [p, setP] = useState(priority);
  const [c, setC] = useState(category);
  const [reason, setReason] = useState("");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Case controls</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        <Field label="Status" htmlFor="status">
          <Select id="status" value={s} onChange={(e) => setS(e.target.value)}>
            {CASE_STATUSES.map((x) => (
              <option key={x} value={x}>
                {x.replace("_", " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="priority">
          <Select id="priority" value={p} onChange={(e) => setP(e.target.value)}>
            {["low", "medium", "high", "critical"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </Field>
        <Field label="Category" htmlFor="category" hint="Classifying into F7 moves the case into the restricted vault.">
          <Select id="category" value={c} onChange={(e) => setC(e.target.value)}>
            <option value="">Unclassified</option>
            {categories.map((x) => (
              <option key={x.code} value={x.code}>
                {x.code} · {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Reason" htmlFor="reason" hint="Required when closing or re-opening.">
          <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </Field>
        {error ? <Callout tone="danger">{error}</Callout> : null}
        <Button
          className="w-full"
          disabled={busy}
          onClick={() =>
            run(`/api/staff/cases/${caseId}`, "PATCH", {
              status: s !== status ? s : undefined,
              priority: p !== priority ? p : undefined,
              categoryCode: c && c !== category ? c : undefined,
              reason: reason || undefined,
            })
          }
        >
          Save changes
        </Button>
      </CardBody>
    </Card>
  );
}

export function AssignForm({
  caseId,
  staff,
  sensitive,
  assigned,
}: {
  caseId: string;
  staff: { id: string; label: string; vault: boolean }[];
  sensitive: boolean;
  assigned: string[];
}) {
  const { run, busy, error } = useMutation();
  const options = staff.filter((s) => !assigned.includes(s.id) && (!sensitive || s.vault));
  const [userId, setUserId] = useState(options[0]?.id ?? "");
  const [role, setRole] = useState("support");
  return (
    <div className="space-y-2 border-t border-line pt-3">
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Select aria-label="Officer" value={userId} onChange={(e) => setUserId(e.target.value)}>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="support">support</option>
          <option value="lead">lead</option>
        </Select>
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button
        size="sm"
        variant="secondary"
        disabled={busy || !userId}
        onClick={() => run(`/api/staff/cases/${caseId}/assignments`, "POST", { userId, role })}
      >
        Assign
      </Button>
      {sensitive ? <p className="text-xs text-subtle">Only cleared officers are listed for sensitive cases.</p> : null}
    </div>
  );
}

export function NoteForm({ caseId }: { caseId: string }) {
  const { run, busy, error } = useMutation();
  const [body, setBody] = useState("");
  return (
    <div className="space-y-2">
      <Textarea
        aria-label="New note"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        maxLength={10000}
        placeholder="Add an internal note (visible to officers with access to this case)"
      />
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button
        size="sm"
        disabled={busy || !body.trim()}
        onClick={async () => {
          if (await run(`/api/staff/cases/${caseId}/notes`, "POST", { body })) setBody("");
        }}
      >
        Add note
      </Button>
    </div>
  );
}

export function ReferralForm({ caseId }: { caseId: string }) {
  const { run, busy, error } = useMutation();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ targetInstitution: "", purpose: "", legalBasis: "" });
  if (!open)
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Draft referral
      </Button>
    );
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <Field label="Institution" htmlFor="ri">
        <Input
          id="ri"
          value={v.targetInstitution}
          onChange={(e) => setV({ ...v, targetInstitution: e.target.value })}
          maxLength={160}
        />
      </Field>
      <Field label="Purpose / request" htmlFor="rp">
        <Textarea id="rp" rows={3} value={v.purpose} onChange={(e) => setV({ ...v, purpose: e.target.value })} maxLength={4000} />
      </Field>
      <Field label="Legal basis" htmlFor="rl">
        <Input id="rl" value={v.legalBasis} onChange={(e) => setV({ ...v, legalBasis: e.target.value })} maxLength={1000} />
      </Field>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <Button
        size="sm"
        disabled={busy}
        onClick={async () => {
          if (await run(`/api/staff/cases/${caseId}/referrals`, "POST", v)) setOpen(false);
        }}
      >
        Submit for approval
      </Button>
    </div>
  );
}

export function IdentifierStatusForm({ kind, id, current }: { kind: "phone" | "account"; id: string; current: string }) {
  const { run, busy, error } = useMutation();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(current);
  const [noteEn, setNoteEn] = useState("");
  const [noteSo, setNoteSo] = useState("");
  if (!open)
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Public status
      </Button>
    );
  return (
    <div className="w-full space-y-2 rounded-lg border border-line p-3">
      <Select aria-label="Public status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="none">Not public</option>
        <option value="reported">Reported (unverified)</option>
        <option value="under_review">Under review</option>
        <option value="verified_alert">Verified alert</option>
      </Select>
      <Input
        aria-label="Public note (English)"
        placeholder="Public note (English)"
        value={noteEn}
        onChange={(e) => setNoteEn(e.target.value)}
        maxLength={400}
      />
      <Input
        aria-label="Public note (Somali)"
        placeholder="Qoraal dadweyne (Soomaali)"
        value={noteSo}
        onChange={(e) => setNoteSo(e.target.value)}
        maxLength={400}
      />
      <p className="text-xs text-subtle">Shown to anyone who checks this {kind}. Never include names or victim details.</p>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            if (
              await run("/api/staff/identifiers/status", "POST", {
                kind,
                id,
                status,
                noteEn: noteEn || undefined,
                noteSo: noteSo || undefined,
              })
            )
              setOpen(false);
          }}
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function CustodyButton({ id }: { id: string }) {
  const { csrf } = useStaff();
  const [log, setLog] = useState<{ action: string; at: string; actor: string | null; hash: string }[] | null>(null);
  return (
    <>
      <button
        type="button"
        className="text-xs text-muted underline hover:text-ink"
        onClick={async () =>
          setLog(log ? null : (await api<{ custody: typeof log }>(`/api/staff/evidence/${id}/custody`, { csrf })).custody)
        }
      >
        Custody
      </button>
      {log ? (
        <ol className="basis-full space-y-1 rounded-lg bg-canvas p-3 text-xs">
          {log.map((l, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="font-mono">{l.action}</span>
              <span className="text-subtle">
                {l.actor ?? "system"} · {new Date(l.at).toLocaleString()} · {l.hash.slice(0, 10)}…
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}
