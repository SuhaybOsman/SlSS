"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { ApiError, api } from "@/lib/api-client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ next: string }>("/api/auth/login", {
        body: { staffId: fd.get("staffId"), password: fd.get("password") },
      });
      router.push(r.next === "mfa_blocked" ? "/staff/mfa?blocked=1" : "/staff/mfa");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardBody className="space-y-5 py-6">
        <div>
          <h1 className="text-lg font-semibold">Staff sign-in</h1>
          <p className="text-sm text-muted">Step 1 of 2 · Staff ID and password</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Staff ID" htmlFor="staffId">
            <Input id="staffId" name="staffId" autoComplete="username" required maxLength={32} className="uppercase" />
          </Field>
          <Field label="Password" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
          </Field>
          {error ? <Callout tone="danger">{error}</Callout> : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Checking…" : "Continue"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
