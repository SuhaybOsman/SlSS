import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { requireStaffPage } from "@/server/auth/guard";
import { systemHealth } from "@/server/services/admin";
import { env } from "@/server/env";

export const metadata = { title: "System health" };

export default async function AdminHome() {
  const actor = await requireStaffPage("security.read");
  const h = await systemHealth(actor);
  const e = env();
  const tiles = [
    ["Database", h.dbOk ? `OK · ${h.dbMs} ms` : "DOWN"],
    ["Staff accounts", h.users],
    ["Active sessions", h.active_sessions],
    ["Locked accounts", h.locked],
    ["Security events (24h)", h.events_24h],
    ["High/critical (24h)", h.high_events_24h],
    ["Reports (24h)", h.reports_24h],
    ["Public checks (24h)", h.lookups_24h],
    ["Evidence not clean-scanned", h.unscanned],
  ] as const;
  const config = [
    ["Rate limiter", e.REDIS_URL ? "Redis" : "In-memory (development only)", !!e.REDIS_URL],
    ["Malware scanning", e.CLAMAV_HOST ? `ClamAV @ ${e.CLAMAV_HOST}` : "Not configured", !!e.CLAMAV_HOST],
    ["Staff zone separation", e.STAFF_HOST ? `Staff host ${e.STAFF_HOST}` : "Not configured (single host)", !!e.STAFF_HOST],
    ["Evidence storage", "Local encrypted (AES-256-GCM)", true],
    ["Public status banner", e.SITE_STATUS, e.SITE_STATUS !== "official"],
    ["HTTPS origin", e.APP_ORIGIN.startsWith("https://") ? "Yes" : "No (development)", e.APP_ORIGIN.startsWith("https://")],
  ] as const;
  return (
    <>
      <PageHeader title="System health" lead="Operational and security indicators. Administrators cannot see case content." />
      <div className="grid gap-3 sm:grid-cols-3">
        {tiles.map(([l, v]) => (
          <div key={l} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <p className="text-xs text-muted">{l}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Security configuration</CardTitle>
        </CardHeader>
        <CardBody>
          <ul className="divide-y divide-line text-sm">
            {config.map(([k, v, ok]) => (
              <li key={k} className="flex items-center justify-between py-2">
                <span>{k}</span>
                <Badge tone={ok ? "ok" : "warn"}>{v}</Badge>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
      {!e.CLAMAV_HOST ? (
        <Callout tone="warn" className="mt-4">
          Uploads are stored but not virus-scanned. Downloads of unscanned files are blocked in production.
        </Callout>
      ) : null}
    </>
  );
}
