import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, Info, ShieldAlert, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";

const tones = {
  info: { cls: "border-info/20 bg-info-50 text-info", Icon: Info },
  warn: { cls: "border-warn/20 bg-warn-50 text-warn", Icon: AlertTriangle },
  danger: { cls: "border-danger/20 bg-danger-50 text-danger", Icon: ShieldAlert },
  ok: { cls: "border-ok/20 bg-ok-50 text-ok", Icon: CheckCircle2 },
} as const;

export function Callout({
  tone = "info",
  title,
  children,
  className,
  ...props
}: { tone?: keyof typeof tones; title?: ReactNode } & ComponentProps<"div">) {
  const { cls, Icon } = tones[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm", cls, className)}
      {...props}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="text-ink/80">{children}</div>
      </div>
    </div>
  );
}
