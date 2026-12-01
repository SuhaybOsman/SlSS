import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const badge = cva("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", {
  variants: {
    tone: {
      neutral: "bg-canvas text-muted ring-line",
      brand: "bg-brand-50 text-brand-800 ring-brand-100",
      ok: "bg-ok-50 text-ok ring-ok/20",
      warn: "bg-warn-50 text-warn ring-warn/20",
      danger: "bg-danger-50 text-danger ring-danger/20",
      info: "bg-info-50 text-info ring-info/20",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...props }: ComponentProps<"span"> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...props} />;
}

export type Tone = NonNullable<VariantProps<typeof badge>["tone"]>;
