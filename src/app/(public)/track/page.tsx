import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { getDict } from "@/lib/i18n";
import { Tracker } from "./tracker";

export const metadata: Metadata = { title: "Track my report" };

export default async function TrackPage() {
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <PageHeader title={t.track.title} lead={t.track.lead} />
      <Tracker t={t.track} />
    </div>
  );
}
