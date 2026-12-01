import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { severityTone } from "@/components/public/alert-card";
import { getDict, pick } from "@/lib/i18n";
import { fmtDate } from "@/lib/format";
import { publishedAlert } from "@/server/services/lookup";

export default async function AlertPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { lang, t } = await getDict();
  const a = await publishedAlert(slug);
  if (!a) notFound();
  const advice = pick(a, "advice", lang);
  return (
    <article className="mx-auto max-w-2xl px-4 py-10">
      <Link href="/alerts" className="mb-6 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {t.alerts.back}
      </Link>
      <div className="mb-3 flex items-center gap-3">
        <Badge tone={severityTone[a.severity] ?? "neutral"}>{t.alerts.severity[a.severity]}</Badge>
        <time className="text-sm text-subtle">
          {t.alerts.published} {fmtDate(a.publishedAt, lang)}
        </time>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{pick(a, "title", lang)}</h1>
      <p className="mt-3 text-lg text-muted">{pick(a, "summary", lang)}</p>
      {/* Plain text rendering: alert bodies are never interpreted as HTML. */}
      <div className="mt-6 space-y-4 whitespace-pre-line leading-relaxed text-ink/90">{pick(a, "body", lang)}</div>
      {advice ? (
        <Callout tone="info" title={t.alerts.advice} className="mt-8">
          <p className="whitespace-pre-line">{advice}</p>
        </Callout>
      ) : null}
      <p className="mt-8 text-xs text-subtle">{t.footer.disclaimer}</p>
    </article>
  );
}
