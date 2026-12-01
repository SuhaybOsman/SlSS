import Link from "next/link";
import { ArrowRight, FileWarning, Search, Timer, BookOpen } from "lucide-react";
import { AlertCard } from "@/components/public/alert-card";
import { buttonVariants } from "@/components/ui/button";
import { getDict, pick } from "@/lib/i18n";
import { fmtDate } from "@/lib/format";
import { publishedAlerts } from "@/server/services/lookup";

export default async function HomePage() {
  const { lang, t } = await getDict();
  const alerts = await publishedAlerts(3).catch(() => []);
  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.4fr_1fr] md:py-20">
          <div className="space-y-6">
            <h1 className="max-w-xl text-3xl font-semibold tracking-tight text-ink sm:text-5xl">{t.home.title}</h1>
            <p className="max-w-xl text-lg text-muted">{t.home.lead}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/report" className={buttonVariants({ size: "lg" })}>
                <FileWarning aria-hidden /> {t.home.ctaReport}
              </Link>
              <Link href="/check" className={buttonVariants({ size: "lg", variant: "secondary" })}>
                <Search aria-hidden /> {t.home.ctaCheck}
              </Link>
            </div>
            <p className="text-sm text-muted">{t.never}</p>
          </div>
          <aside
            className="self-start rounded-[var(--radius-card)] border border-danger/20 bg-danger-50 p-6"
            aria-labelledby="golden"
          >
            <div className="mb-3 flex items-center gap-2 text-danger">
              <Timer aria-hidden className="size-5" />
              <h2 id="golden" className="font-semibold">
                {t.home.goldenTitle}
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-ink/80">{t.home.goldenBody}</p>
            <Link href="/report" className={buttonVariants({ variant: "danger", size: "sm", className: "mt-4" })}>
              {t.home.ctaReport} <ArrowRight aria-hidden />
            </Link>
          </aside>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="mb-6 text-xl font-semibold">{t.home.stepsTitle}</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {t.home.steps.map((s, i) => (
            <li key={s.t} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <span className="mb-3 inline-flex size-7 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                {i + 1}
              </span>
              <h3 className="font-semibold">{s.t}</h3>
              <p className="mt-1 text-sm text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="text-xl font-semibold">{t.home.latest}</h2>
          <Link href="/alerts" className={buttonVariants({ variant: "link", size: "sm" })}>
            {t.home.allAlerts} <ArrowRight aria-hidden />
          </Link>
        </div>
        {alerts.length ? (
          <div className="grid gap-4 md:grid-cols-3">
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
          <p className="text-sm text-muted">{t.home.noAlerts}</p>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <div className="flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <BookOpen aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-700" />
            <div>
              <h2 className="font-semibold">{t.home.learnTitle}</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">{t.home.learnBody}</p>
            </div>
          </div>
          <Link href="/guides" className={buttonVariants({ variant: "secondary" })}>
            {t.home.learnCta}
          </Link>
        </div>
      </section>
    </>
  );
}
