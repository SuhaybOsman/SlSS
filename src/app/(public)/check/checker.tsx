"use client";

import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Tabs } from "radix-ui";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ApiError, api } from "@/lib/api-client";
import type { Dict } from "@/lib/i18n/en";
import { MOBILE_MONEY_PROVIDERS, normalizeAccount, normalizePhone } from "@/lib/identifiers";
import { cn } from "@/lib/cn";

type Lookup = {
  status: "none" | "reported" | "under_review" | "verified_alert";
  noteSo: string | null;
  noteEn: string | null;
  updatedAt: string | null;
};
type MessageResult = { level: "low" | "medium" | "high"; signals: (keyof Dict["check"]["signals"])[] };

const statusStyle = {
  none: { cls: "border-line bg-surface", Icon: Info, icon: "text-muted" },
  reported: { cls: "border-warn/30 bg-warn-50", Icon: AlertTriangle, icon: "text-warn" },
  under_review: { cls: "border-warn/30 bg-warn-50", Icon: AlertTriangle, icon: "text-warn" },
  verified_alert: { cls: "border-danger/30 bg-danger-50", Icon: ShieldAlert, icon: "text-danger" },
} as const;

export function Checker({ t, payments, lang }: { t: Dict["check"]; payments: Dict["report"]["payments"]; lang: "so" | "en" }) {
  const [result, setResult] = useState<Lookup | null>(null);
  const [msg, setMsg] = useState<MessageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 429
          ? e.message
          : e instanceof ApiError && e.status === 422
            ? t.invalidPhone
            : "Error",
      );
    } finally {
      setBusy(false);
    }
  };

  const onPhone = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const phone = String(new FormData(e.currentTarget).get("phone") ?? "");
    if (!normalizePhone(phone)) return setError(t.invalidPhone);
    void run(async () => setResult(await api<Lookup>("/api/public/lookup/phone", { body: { phone } })));
  };
  const onAccount = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const provider = String(fd.get("provider")) as (typeof MOBILE_MONEY_PROVIDERS)[number];
    const number = String(fd.get("number") ?? "");
    if (!normalizeAccount(provider, number)) return setError(t.invalidAccount);
    void run(async () => setResult(await api<Lookup>("/api/public/lookup/account", { body: { account: { provider, number } } })));
  };
  const onMessage = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const message = String(new FormData(e.currentTarget).get("message") ?? "");
    if (message.trim().length < 5) return;
    void run(async () => setMsg(await api<MessageResult>("/api/public/lookup/message", { body: { message } })));
  };

  const tabCls =
    "flex-1 rounded-md px-3 py-2 text-sm text-muted data-[state=active]:bg-surface data-[state=active]:font-medium data-[state=active]:text-ink data-[state=active]:shadow-sm";

  return (
    <div className="space-y-6">
      <Tabs.Root
        defaultValue="phone"
        onValueChange={() => {
          setResult(null);
          setMsg(null);
          setError(null);
        }}
      >
        <Tabs.List className="mb-4 flex gap-1 rounded-lg bg-line/60 p-1" aria-label={t.title}>
          <Tabs.Trigger value="phone" className={tabCls}>
            {t.tabPhone}
          </Tabs.Trigger>
          <Tabs.Trigger value="account" className={tabCls}>
            {t.tabAccount}
          </Tabs.Trigger>
          <Tabs.Trigger value="message" className={tabCls}>
            {t.tabMessage}
          </Tabs.Trigger>
        </Tabs.List>
        <Card>
          <CardBody>
            <Tabs.Content value="phone">
              <form onSubmit={onPhone} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field label={t.phone} htmlFor="phone" className="flex-1">
                  <Input
                    id="phone"
                    name="phone"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="063 4xxxxxx"
                    required
                    maxLength={32}
                  />
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t.checking : t.check}
                </Button>
              </form>
            </Tabs.Content>
            <Tabs.Content value="account">
              <form onSubmit={onAccount} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
                <Field label={t.provider} htmlFor="provider">
                  <Select id="provider" name="provider" defaultValue="zaad">
                    {MOBILE_MONEY_PROVIDERS.map((p) => (
                      <option key={p} value={p}>
                        {payments[p]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t.account} htmlFor="number">
                  <Input id="number" name="number" autoComplete="off" required maxLength={40} />
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t.checking : t.check}
                </Button>
              </form>
            </Tabs.Content>
            <Tabs.Content value="message">
              <form onSubmit={onMessage} className="space-y-3">
                <Field label={t.message} htmlFor="message">
                  <Textarea id="message" name="message" rows={5} maxLength={2000} required />
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t.checking : t.check}
                </Button>
              </form>
            </Tabs.Content>
          </CardBody>
        </Card>
      </Tabs.Root>

      {error ? <Callout tone="danger">{error}</Callout> : null}

      <div aria-live="polite">
        {result ? <LookupResult r={result} t={t} lang={lang} /> : null}
        {msg ? (
          <div
            className={cn(
              "space-y-3 rounded-[var(--radius-card)] border p-5",
              msg.level === "high"
                ? statusStyle.verified_alert.cls
                : msg.level === "medium"
                  ? statusStyle.reported.cls
                  : statusStyle.none.cls,
            )}
          >
            <p className="font-semibold" data-testid="message-level">
              {t.msgLevel[msg.level]}
            </p>
            {msg.signals.length ? (
              <ul className="space-y-1.5">
                {msg.signals.map((s) => (
                  <li key={s} className="flex gap-2 text-sm text-ink/80">
                    <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" /> {t.signals[s]}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t.msgNone}</p>
            )}
          </div>
        ) : null}
      </div>

      <p className="text-xs leading-relaxed text-subtle">{t.disclaimer}</p>
    </div>
  );
}

function LookupResult({ r, t, lang }: { r: Lookup; t: Dict["check"]; lang: "so" | "en" }) {
  const s = statusStyle[r.status];
  const note = lang === "so" ? (r.noteSo ?? r.noteEn) : (r.noteEn ?? r.noteSo);
  const Icon = r.status === "none" ? CheckCircle2 : s.Icon;
  return (
    <div
      className={cn("space-y-2 rounded-[var(--radius-card)] border p-5", s.cls)}
      data-testid="lookup-result"
      data-status={r.status}
    >
      <p className="flex items-center gap-2 font-semibold">
        <Icon aria-hidden className={cn("size-5", s.icon)} /> {t.status[r.status].t}
      </p>
      <p className="text-sm text-ink/80">{t.status[r.status].d}</p>
      {note ? (
        <p className="text-sm">
          <span className="font-medium">{t.note}: </span>
          {note}
        </p>
      ) : null}
      {r.updatedAt ? (
        <p className="text-xs text-subtle">
          {t.updated}: {new Date(r.updatedAt).toLocaleDateString()}
        </p>
      ) : null}
      <Link href="/report" className="inline-block text-sm font-medium text-brand-700 underline">
        {t.reportIt}
      </Link>
    </div>
  );
}
