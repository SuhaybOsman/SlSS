import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";
import { Checker } from "./checker";

export const metadata: Metadata = { title: "Check a number" };

export default async function CheckPage() {
  const { lang, t } = await getDict();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={t.check.title} lead={t.check.lead} />
      <Checker t={t.check} payments={t.report.payments} lang={lang} />
    </div>
  );
}
