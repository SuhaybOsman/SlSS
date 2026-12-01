"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/form";
import { ApiError, api } from "@/lib/api-client";
import type { Dict } from "@/lib/i18n/en";

type Status = { reference: string; status: keyof Dict["track"]["statuses"]; submittedAt: string };

export function Tracker({ t }: { t: Dict["track"] }) {
  const [creds, setCreds] = useState<{ reference: string; pin: string } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const onTrack = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const c = {
      reference: String(fd.get("reference") ?? "")
        .trim()
        .toUpperCase(),
      pin: String(fd.get("pin") ?? "").trim(),
    };
    setError(null);
    setBusy(true);
    try {
      setStatus(await api<Status>("/api/public/track", { body: c }));
      setCreds(c);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? err.message : t.notFound);
    } finally {
      setBusy(false);
    }
  };

  const onMessage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!creds) return;
    const form = e.currentTarget;
    const message = String(new FormData(form).get("message") ?? "");
    setBusy(true);
    try {
      await api("/api/public/track/message", { body: { ...creds, message } });
      setSent(true);
      form.reset();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.notFound);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardBody>
          <form onSubmit={onTrack} className="space-y-4">
            <Field label={t.reference} htmlFor="reference">
              <Input
                id="reference"
                name="reference"
                placeholder="SLSS-2026-XXXXXX"
                autoComplete="off"
                required
                maxLength={20}
                className="font-mono uppercase"
              />
            </Field>
            <Field label={t.pin} htmlFor="pin">
              <Input
                id="pin"
                name="pin"
                inputMode="numeric"
                autoComplete="off"
                required
                pattern="\d{6}"
                maxLength={6}
                className="font-mono"
              />
            </Field>
            <Button type="submit" disabled={busy}>
              {t.submit}
            </Button>
          </form>
        </CardBody>
      </Card>
      {error ? <Callout tone="danger">{error}</Callout> : null}
      {status ? (
        <Card aria-live="polite">
          <CardBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">{t.status}</p>
                <p className="font-semibold" data-testid="track-status">
                  {t.statuses[status.status]}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">{t.submitted}</p>
                <p>{new Date(status.submittedAt).toLocaleDateString()}</p>
              </div>
            </div>
            <form onSubmit={onMessage} className="space-y-3 border-t border-line pt-4">
              <Field label={t.addInfo} htmlFor="message" hint={t.addInfoHint}>
                <Textarea id="message" name="message" rows={4} maxLength={3000} required />
              </Field>
              <Button type="submit" variant="secondary" disabled={busy}>
                {t.send}
              </Button>
              {sent ? <Callout tone="ok">{t.sent}</Callout> : null}
            </form>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
