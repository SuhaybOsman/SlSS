import { redirect } from "next/navigation";
import { Callout } from "@/components/ui/callout";
import { currentActor } from "@/server/auth/session";
import { MfaForm } from "./mfa-form";

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ blocked?: string }> }) {
  const actor = await currentActor();
  if (!actor) redirect("/staff/login");
  if (actor.mfaVerified) redirect(actor.mustChangePassword ? "/staff/password" : "/staff");
  const { blocked } = await searchParams;
  if (blocked || (!actor.mfaEnabled && blocked !== undefined)) {
    return (
      <Callout tone="warn" title="Two-step verification is not set up">
        Your enrolment window has closed. Ask an administrator to reset two-step verification for your account, then sign in
        again.
      </Callout>
    );
  }
  return <MfaForm csrf={actor.csrfToken} enrol={!actor.mfaEnabled} />;
}
