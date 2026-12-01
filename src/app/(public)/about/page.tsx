import type { Metadata } from "next";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "About" };

export default async function AboutPage() {
  const { t } = await getDict();
  const status = env().SITE_STATUS;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={t.about.title} />
      <div className="prose-slss space-y-4">
        {t.about.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <h2>{t.about.statusTitle}</h2>
        <Callout tone="warn">
          {status === "official" ? t.tagline : status === "concept" ? t.concept.concept : t.concept.pilot}
        </Callout>
        <h2>{t.about.integrationsTitle}</h2>
        <p>{t.about.integrations}</p>
      </div>
    </div>
  );
}
