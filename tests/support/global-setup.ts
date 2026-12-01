import { execFileSync } from "node:child_process";
import { Client } from "pg";

/**
 * Integration tests run against a dedicated local database (slss_test), recreated from the
 * migrations and the fictional seed on every run. Skipped when only unit tests are selected.
 */
export default async function setup() {
  const onlyUnit = process.argv.some((a) => a.includes("tests/unit"));
  if (onlyUnit) return;
  await import("./env");
  const url = new URL(process.env.DATABASE_URL!);
  const dbName = url.pathname.slice(1);
  if (!/^slss_test/.test(dbName)) throw new Error("Integration tests must use a database whose name starts with slss_test");
  const admin = new URL(url.toString());
  admin.pathname = "/postgres";
  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${dbName}`);
  await c.end();
  const env = { ...process.env, DATABASE_MIGRATION_URL: url.toString(), NODE_ENV: "test" } as NodeJS.ProcessEnv;
  execFileSync("npx", ["tsx", "scripts/migrate.ts"], { env, stdio: "inherit" });
  execFileSync("npx", ["tsx", "scripts/seed.ts"], { env, stdio: "inherit" });
}
