import type { Metadata } from "next";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "Help & emergency" };

export default async function ContactPage() {
  const { t } = await getDict();
  const c = t.contact;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={c.title} />
      <div className="space-y-4">
        <Callout tone="danger" title={c.emergencyTitle}>
          {c.emergencyBody}
        </Callout>
        <Callout tone="warn" title={c.moneyTitle}>
          {c.moneyBody}
        </Callout>
        <Callout tone="info" title={c.accountTitle}>
          {c.accountBody}
        </Callout>
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-semibold">{c.contactTitle}</h2>
          <p className="mt-1 text-sm text-muted">{c.contactBody}</p>
          <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-xs text-subtle">{c.placeholder}</p>
        </section>
      </div>
    </div>
  );
}
