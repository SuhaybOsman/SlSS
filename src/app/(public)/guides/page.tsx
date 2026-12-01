import type { Metadata } from "next";
import { ShieldCheck, Lock } from "lucide-react";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";
import { publicTaxonomy } from "@/server/services/lookup";

export const metadata: Metadata = { title: "Safety guides" };

export default async function GuidesPage() {
  const { lang, t } = await getDict();
  const { families, categories } = await publicTaxonomy();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader title={t.guides.title} lead={t.guides.lead} />
      <section className="mb-12 rounded-[var(--radius-card)] border border-line bg-surface p-6">
        <h2 className="mb-4 font-semibold">{t.guides.rulesTitle}</h2>
        <ol className="space-y-3">
          {t.guides.rules.map((r, i) => (
            <li key={r} className="flex gap-3 text-sm">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                {i + 1}
              </span>
              <span className="pt-0.5">{r}</span>
            </li>
          ))}
        </ol>
      </section>

      <Callout tone="warn" title={t.guides.sensitiveTitle} className="mb-12">
        {t.guides.sensitiveBody}
      </Callout>

      <section>
        <h2 className="text-xl font-semibold">{t.guides.typesTitle}</h2>
        <p className="mb-6 mt-1 text-muted">{t.guides.typesLead}</p>
        <div className="space-y-3">
          {families.map((f) => (
            <details
              key={f.code}
              className="group rounded-[var(--radius-card)] border border-line bg-surface"
              open={f.code === "F1"}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
                <span className="flex items-center gap-2 font-medium">
                  {f.sensitive ? (
                    <Lock aria-hidden className="size-4 text-warn" />
                  ) : (
                    <ShieldCheck aria-hidden className="size-4 text-brand-700" />
                  )}
                  {lang === "so" ? f.nameSo : f.nameEn}
                </span>
                <span className="text-xs text-subtle">{categories.filter((c) => c.family === f.code).length}</span>
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {categories
                  .filter((c) => c.family === f.code)
                  .map((c) => (
                    <li key={c.code} className="px-5 py-3">
                      <p className="text-sm font-medium">{lang === "so" ? c.nameSo : c.nameEn}</p>
                      <p className="mt-0.5 text-sm text-muted">{lang === "so" ? c.definitionSo : c.definitionEn}</p>
                    </li>
                  ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
