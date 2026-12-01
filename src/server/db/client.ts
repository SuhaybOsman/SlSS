import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env";
import * as schema from "./schema";

declare global {
  var __slssPool: Pool | undefined;
}

function pool(): Pool {
  if (!globalThis.__slssPool) {
    globalThis.__slssPool = new Pool({
      connectionString: env().DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      statement_timeout: 15_000,
      application_name: "slss-web",
    });
  }
  return globalThis.__slssPool;
}

export type DB = NodePgDatabase<typeof schema>;
let instance: DB | undefined;

export function db(): DB {
  if (!instance) instance = drizzle(pool(), { schema });
  return instance;
}

export async function closeDb(): Promise<void> {
  await globalThis.__slssPool?.end();
  globalThis.__slssPool = undefined;
  instance = undefined;
}

export { schema };
