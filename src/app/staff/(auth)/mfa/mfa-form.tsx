"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { ApiError, api } from "@/lib/api-client";

export function MfaForm({ csrf, enrol }: { csrf: string; enrol: boolean }) {
  const router = useRouter();
  const [setup, setSetup] = useState<{ secret: string; qrSvg: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enrol) return;
    api<{ secret: string; qrSvg: string }>("/api/auth/mfa/setup", { method: "POST", csrf })
      .then(setSetup)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not start enrolment"));
  }, [enrol, csrf]);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ next: string }>("/api/auth/mfa/verify", {
        body: { code: new FormData(e.currentTarget).get("code") },
        csrf,
      });
      router.push(r.next === "change_password" ? "/staff/password" : "/staff");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && err.code === "unauthenticated" && /Sign in/.test(err.message))
        router.push("/staff/login");
      setError(err instanceof ApiError ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardBody className="space-y-5 py-6">
        <div>
          <h1 className="text-lg font-semibold">{enrol ? "Set up two-step verification" : "Verification code"}</h1>
          <p className="text-sm text-muted">Step 2 of 2 · Authenticator app</p>
        </div>
        {enrol ? (
          setup ? (
            <div className="space-y-3 text-sm">
              <p className="text-muted">
                Scan this code with an authenticator app (for example FreeOTP or Aegis), then enter the 6-digit code it shows.
              </p>
              {/* QR is an SVG generated on our server from the otpauth URI; rendered as an image, never as HTML. */}
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(setup.qrSvg)}`}
                alt="QR code for authenticator app"
                className="mx-auto size-44 rounded-lg border border-line bg-white p-2"
              />
              <p className="text-xs text-muted">
                Manual key: <code className="break-all rounded bg-canvas px-1 py-0.5">{setup.secret}</code>
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted">Preparing…</p>
          )
        ) : (
          <p className="text-sm text-muted">Enter the 6-digit code from your authenticator app.</p>
        )}
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="6-digit code" htmlFor="code">
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              className="font-mono tracking-widest"
            />
          </Field>
          {error ? <Callout tone="danger">{error}</Callout> : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Verifying…" : "Verify"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
