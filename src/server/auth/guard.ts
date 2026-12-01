import "server-only";
import { redirect, notFound } from "next/navigation";
import { currentActor, type Actor } from "./session";
import { can, type Permission } from "./rbac";

/** Page guard for staff/admin pages. API routes use staffRoute() instead. */
export async function requireStaffPage(permission?: Permission | Permission[]): Promise<Actor> {
  const actor = await currentActor();
  if (!actor) redirect("/staff/login");
  if (!actor.mfaVerified) redirect("/staff/mfa");
  if (actor.mustChangePassword) redirect("/staff/password");
  if (permission) {
    const list = Array.isArray(permission) ? permission : [permission];
    if (!list.some((p) => can(actor, p))) notFound();
  }
  return actor;
}
