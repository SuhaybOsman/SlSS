import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { actorFromToken, createSession } from "@/server/auth/session";

/** Creates a fully authenticated session for a seeded (fictional) staff member and returns the Actor + raw token. */
export async function actorFor(staffId: string) {
  const [u] = await db().select().from(schema.users).where(eq(schema.users.staffId, staffId)).limit(1);
  if (!u) throw new Error(`no user ${staffId}`);
  const s = await createSession(u.id, { mfaVerified: true, ipHash: "test", userAgent: "vitest" });
  const actor = await actorFromToken(s.token);
  if (!actor) throw new Error("session failed");
  return { actor, token: s.token };
}

export const ids = {
  investigator: "JSL-CY-0388",
  vaultInvestigator: "JSL-CY-0412",
  supervisor: "JSL-SP-0107",
  supervisor2: "JSL-SP-0150",
  analyst: "ANL-0201",
  admin: "ADM-0001",
  auditor: "OVS-AU-0009",
};

export async function caseByNumber(n: string) {
  const [c] = await db().select().from(schema.cases).where(eq(schema.cases.caseNumber, n)).limit(1);
  return c!;
}
