import type { Metadata } from "next";
import { AlertCard } from "@/components/public/alert-card";
import { PageHeader } from "@/components/ui/page-header";
import { getDict, pick } from "@/lib/i18n";
import { fmtDate } from "@/lib/format";
import { publishedAlerts } from "@/server/services/lookup";

export const metadata: Metadata = { title: "Scam alerts" };

export default async function AlertsPage() {
  const { lang, t } = await getDict();
  const alerts = await publishedAlerts(50);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader title={t.alerts.title} lead={t.alerts.lead} />
      {alerts.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {alerts.map((a) => (
            <AlertCard
              key={a.slug}
              href={`/alerts/${a.slug}`}
              title={pick(a, "title", lang)}
              summary={pick(a, "summary", lang)}
              severity={a.severity}
              severityLabel={t.alerts.severity[a.severity]}
              date={fmtDate(a.publishedAt, lang)}
            />
          ))}
        </div>
      ) : (
        <p className="text-muted">{t.home.noAlerts}</p>
      )}
    </div>
  );
}
