import "server-only";
import { AppError } from "../http/errors";
import type { Actor } from "./session";

export type Permission =
  | "report.read"
  | "report.triage"
  | "case.create"
  | "case.read.assigned"
  | "case.read.all"
  | "case.read.sensitive"
  | "case.assign"
  | "case.update"
  | "case.note"
  | "evidence.view"
  | "evidence.download"
  | "duplicate.review"
  | "referral.create"
  | "referral.approve"
  | "alert.draft"
  | "alert.approve"
  | "identifier.publish"
  | "intel.read"
  | "user.manage"
  | "role.manage"
  | "category.manage"
  | "settings.manage"
  | "audit.read"
  | "security.read";

export function can(actor: Actor, p: Permission): boolean {
  return actor.permissions.has(p);
}

export function canAny(actor: Actor, ps: Permission[]): boolean {
  return ps.some((p) => actor.permissions.has(p));
}

export function requirePermission(actor: Actor, p: Permission): void {
  if (!can(actor, p)) throw new AppError("forbidden", "You do not have permission for this action");
}

/** Every staff role is privileged, so every staff session must have passed MFA. */
export function requireFullyAuthenticated(actor: Actor | null): asserts actor is Actor {
  if (!actor) throw new AppError("unauthenticated", "Sign in required");
  if (!actor.mfaVerified) throw new AppError("mfa_required", "Second factor required");
}

/**
 * Object-level authorisation for a case (the BOLA/IDOR guard).
 * - sensitive (F7) cases: need case.read.sensitive AND (assigned OR supervisor-wide read)
 * - other cases: case.read.all, or case.read.assigned + an active assignment
 */
export function canAccessCase(
  actor: Actor,
  c: { sensitivity: "standard" | "restricted" | "sensitive" },
  isAssigned: boolean,
): boolean {
  if (c.sensitivity === "sensitive") {
    return can(actor, "case.read.sensitive") && (isAssigned || can(actor, "case.read.all"));
  }
  if (can(actor, "case.read.all")) return true;
  return can(actor, "case.read.assigned") && isAssigned;
}
