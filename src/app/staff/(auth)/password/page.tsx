import { redirect } from "next/navigation";
import { currentActor } from "@/server/auth/session";
import { PasswordForm } from "./password-form";

export default async function PasswordPage() {
  const actor = await currentActor();
  if (!actor) redirect("/staff/login");
  if (!actor.mfaVerified) redirect("/staff/mfa");
  return <PasswordForm csrf={actor.csrfToken} forced={actor.mustChangePassword} />;
}
