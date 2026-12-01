"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { ApiError, api } from "@/lib/api-client";

export function PasswordForm({ csrf, forced }: { csrf: string; forced: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (fd.get("newPassword") !== fd.get("confirm")) return setError("The new passwords do not match");
    try {
      await api("/api/auth/password", {
        body: { currentPassword: fd.get("currentPassword"), newPassword: fd.get("newPassword") },
        csrf,
      });
      router.push("/staff/login");
    } catch (err) {
      setError(
        err instanceof ApiError ? `${err.message}${Array.isArray(err.details) ? `: ${err.details.join(", ")}` : ""}` : "Failed",
      );
    }
  };
  return (
    <Card>
      <CardBody className="space-y-5 py-6">
        <div>
          <h1 className="text-lg font-semibold">{forced ? "Choose a new password" : "Change password"}</h1>
          <p className="text-sm text-muted">
            At least 12 characters. A short sentence is easier to remember and harder to guess. You will be signed out everywhere.
          </p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Current password" htmlFor="currentPassword">
            <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="New password" htmlFor="newPassword">
            <Input
              id="newPassword"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </Field>
          <Field label="Repeat new password" htmlFor="confirm">
            <Input
              id="confirm"
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </Field>
          {error ? <Callout tone="danger">{error}</Callout> : null}
          <Button type="submit" className="w-full">
            Save and sign out
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
