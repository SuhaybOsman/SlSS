import "server-only";
import { db, schema, type DB } from "../db/client";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export type AuditEntry = {
  actorId?: string | null;
  actorType?: "user" | "public" | "system";
  action: string; // e.g. case.view, evidence.download
  targetType?: string;
  targetId?: string;
  ipHash?: string | null;
  details?: Record<string, unknown>;
};

/** Writes one hash-chained audit entry. Never put plaintext personal data in details. */
export async function audit(entry: AuditEntry, tx?: Tx): Promise<void> {
  await (tx ?? db()).insert(schema.auditLogs).values({
    actorId: entry.actorId ?? null,
    actorType: entry.actorType ?? (entry.actorId ? "user" : "system"),
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    ipHash: entry.ipHash ?? null,
    details: entry.details ?? {},
  });
}

export async function securityEvent(
  kind: string,
  severity: "low" | "medium" | "high" | "critical",
  opts: { userId?: string | null; ipHash?: string | null; details?: Record<string, unknown> } = {},
): Promise<void> {
  await db()
    .insert(schema.securityEvents)
    .values({
      kind,
      severity,
      userId: opts.userId ?? null,
      ipHash: opts.ipHash ?? null,
      details: opts.details ?? {},
    });
  if (severity === "high" || severity === "critical") {
    // Structured log line for the SIEM (Wazuh/OpenSearch) to alert on.
    console.warn(JSON.stringify({ level: "warn", type: "security_event", kind, severity, at: new Date().toISOString() }));
  }
}

export type { Tx };
