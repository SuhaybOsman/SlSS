"use client";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export function MobileNav({
  items,
  labels,
}: {
  items: { href: string; label: string }[];
  labels: { menu: string; close: string };
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  return (
    <div className="xl:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-brand-50"
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        <span className="sr-only">{open ? labels.close : labels.menu}</span>
      </button>
      {open ? (
        <nav id="mobile-nav" className="absolute inset-x-0 top-full border-b border-line bg-surface px-4 py-3 shadow-sm">
          <ul className="space-y-1">
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm text-ink hover:bg-brand-50"
                  aria-current={path === i.href ? "page" : undefined}
                >
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
