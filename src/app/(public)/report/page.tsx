import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";
import { publicTaxonomy } from "@/server/services/lookup";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report a scam" };

export default async function ReportPage() {
  const { lang, t } = await getDict();
  const { families, categories } = await publicTaxonomy();
  const groups = families.map((f) => ({
    code: f.code,
    name: lang === "so" ? f.nameSo : f.nameEn,
    sensitive: f.sensitive,
    categories: categories
      .filter((c) => c.family === f.code)
      .map((c) => ({ code: c.code, name: lang === "so" ? c.nameSo : c.nameEn })),
  }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={t.report.title} lead={t.report.lead} />
      <ReportForm groups={groups} t={t.report} f={t.form} />
    </div>
  );
}
