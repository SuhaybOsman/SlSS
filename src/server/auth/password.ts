import "server-only";
import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id with OWASP Password Storage Cheat Sheet parameters
 * (m = 19 MiB, t = 2, p = 1). Raise memoryCost on production hardware.
 */
const OPTIONS = { algorithm: 2 /* Argon2id */, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export async function hashSecret(secret: string): Promise<string> {
  return hash(secret, OPTIONS);
}

export async function verifySecret(stored: string, candidate: string): Promise<boolean> {
  try {
    return await verify(stored, candidate);
  } catch {
    return false;
  }
}

// Used when the account does not exist so that response time does not reveal it.
let dummyHash: Promise<string> | undefined;
export async function burnVerifyTime(candidate: string): Promise<void> {
  dummyHash ??= hashSecret("slss-dummy-password-for-timing");
  await verifySecret(await dummyHash, candidate);
}

const COMMON = new Set([
  "password",
  "password123",
  "123456789012",
  "qwertyuiop12",
  "somaliland123",
  "hargeisa2026",
  "letmein12345",
  "admin1234567",
]);

/** Returns a list of problems; empty means acceptable. Length over composition (NIST SP 800-63B). */
export function passwordProblems(pw: string, context: string[] = []): string[] {
  const problems: string[] = [];
  if (pw.length < 12) problems.push("min_length");
  if (pw.length > 128) problems.push("max_length");
  if (COMMON.has(pw.toLowerCase())) problems.push("common");
  if (/^(.)\1+$/.test(pw)) problems.push("repeated");
  const lower = pw.toLowerCase();
  if (context.some((c) => c.length >= 4 && lower.includes(c.toLowerCase()))) problems.push("contains_personal_info");
  return problems;
}
