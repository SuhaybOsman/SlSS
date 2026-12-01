import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "How it works" };

export default async function HowPage() {
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={t.how.title} lead={t.how.lead} />
      <ol className="relative space-y-6 border-l border-line pl-6">
        {t.how.steps.map((s, i) => (
          <li key={s.t}>
            <span className="absolute -left-3 inline-flex size-6 items-center justify-center rounded-full border border-line bg-surface text-xs font-semibold text-brand-700">
              {i + 1}
            </span>
            <h2 className="font-semibold">{s.t}</h2>
            <p className="mt-1 text-sm text-muted">{s.d}</p>
          </li>
        ))}
      </ol>
      <h2 className="mb-4 mt-12 text-xl font-semibold">{t.how.principlesTitle}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {t.how.principles.map((p) => (
          <div key={p.t} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
            <h3 className="font-medium">{p.t}</h3>
            <p className="mt-1 text-sm text-muted">{p.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
