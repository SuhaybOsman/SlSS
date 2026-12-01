"use client";
import { Languages } from "lucide-react";
import { usePathname } from "next/navigation";

/** Plain form POST so it works without JavaScript-heavy routing and keeps the cookie HttpOnly. */
export function LangToggle({ to, label }: { to: "so" | "en"; label: string }) {
  const path = usePathname() || "/";
  return (
    <form action="/api/lang" method="post">
      <input type="hidden" name="lang" value={to} />
      <input type="hidden" name="back" value={path} />
      <button
        type="submit"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted hover:bg-brand-50 hover:text-ink"
        lang={to}
      >
        <Languages aria-hidden className="size-4" />
        {label}
      </button>
    </form>
  );
}
