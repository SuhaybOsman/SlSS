/**
 * Minimal, auditable SQL migration runner.
 * - Applies migrations/*.sql in lexical order, each in its own transaction.
 * - Records filename + SHA-256 in schema_migrations; refuses to run if an
 *   already-applied file was modified (tamper/drift detection).
 * Usage: DATABASE_MIGRATION_URL=postgres://... npx tsx scripts/migrate.ts
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

async function main() {
  const url = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_MIGRATION_URL is not set");
  const dir = join(process.cwd(), "migrations");
  const files = readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort();

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY, sha256 char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const applied = new Map<string, string>(
      (await client.query<{ filename: string; sha256: string }>("SELECT filename, sha256 FROM schema_migrations")).rows.map(
        (r) => [r.filename, r.sha256],
      ),
    );
    for (const file of files) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- file names come from the migrations directory and match a strict pattern
      const sql = readFileSync(join(dir, file), "utf8");
      const sha = createHash("sha256").update(sql).digest("hex");
      const prev = applied.get(file);
      if (prev) {
        if (prev !== sha) throw new Error(`Migration ${file} was modified after it was applied`);
        continue;
      }
      process.stdout.write(`applying ${file} ... `);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename, sha256) VALUES ($1, $2)", [file, sha]);
        await client.query("COMMIT");
        process.stdout.write("ok\n");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
