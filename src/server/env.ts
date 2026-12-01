import "server-only";
import { z } from "zod";

/**
 * Validated server configuration. Secrets come only from the environment
 * (or a secret manager that injects them); nothing is hard-coded.
 */
const b64Key = z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 random bytes, base64-encoded");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().optional(),
  APP_ORIGIN: z.string().url(),
  STAFF_HOST: z.string().optional(), // e.g. staff.slss.example — staff routes only served on this host
  DATA_ENCRYPTION_KEY: b64Key, // AES-256-GCM key for field + file encryption
  DATA_ENCRYPTION_KEY_ID: z
    .string()
    .regex(/^[a-z0-9]{1,12}$/)
    .default("k1"),
  HASH_PEPPER: b64Key, // HMAC key for hashing IPs and lookup values
  EVIDENCE_STORAGE_DIR: z.string().default("./.data/evidence"),
  CLAMAV_HOST: z.string().optional(),
  CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
  SITE_STATUS: z.enum(["concept", "pilot", "official"]).default("concept"),
  TRUST_PROXY_HEADERS: z.enum(["true", "false"]).default("false"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Print only variable names, never values.
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${names}`);
  }
  if (parsed.data.NODE_ENV === "production") {
    if (!parsed.data.REDIS_URL) throw new Error("REDIS_URL is required in production (rate limiting)");
    const origin = new URL(parsed.data.APP_ORIGIN);
    const localTest = origin.hostname === "localhost" || origin.hostname === "127.0.0.1";
    // A production build may be exercised locally (e2e); any real deployment must use https.
    if (origin.protocol !== "https:" && !localTest) throw new Error("APP_ORIGIN must be https in production");
  }
  cached = parsed.data;
  return cached;
}
