import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/badge";

export const severityTone: Record<string, Tone> = { info: "info", warning: "warn", critical: "danger" };

export function AlertCard({
  href,
  title,
  summary,
  severity,
  severityLabel,
  date,
}: {
  href: string;
  title: string;
  summary: string;
  severity: string;
  severityLabel: string;
  date: string;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-brand-600"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <Badge tone={severityTone[severity] ?? "neutral"}>{severityLabel}</Badge>
        <time className="text-xs text-subtle">{date}</time>
      </div>
      <h3 className="font-semibold text-ink group-hover:text-brand-700">{title}</h3>
      <p className="mt-1 line-clamp-3 text-sm text-muted">{summary}</p>
    </Link>
  );
}
