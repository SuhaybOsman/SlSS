import Image from "next/image";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { LangToggle } from "@/components/layout/lang-toggle";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavLink } from "@/components/layout/nav-link";
import { buttonVariants } from "@/components/ui/button";
import { getDict } from "@/lib/i18n";
import { env } from "@/server/env";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const { lang, t } = await getDict();
  const status = env().SITE_STATUS;
  const nav = [
    { href: "/check", label: t.nav.check },
    { href: "/alerts", label: t.nav.alerts },
    { href: "/guides", label: t.nav.guides },
    { href: "/track", label: t.nav.track },
  ];
  const more = [
    { href: "/how-it-works", label: t.nav.how },
    { href: "/contact", label: t.nav.contact },
  ];
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
      >
        {t.skip}
      </a>
      {status !== "official" ? (
        <div className="border-b border-warn/20 bg-warn-50 px-4 py-2 text-center text-xs text-warn" role="note">
          {status === "concept" ? t.concept.concept : t.concept.pilot}
        </div>
      ) : null}
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Brand compact />
          <nav aria-label="Main" className="hidden items-center xl:flex">
            {nav.map((n) => (
              <NavLink key={n.href} href={n.href}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <LangToggle to={lang === "so" ? "en" : "so"} label={t.otherLang} />
            <Link href="/report" className={buttonVariants({ size: "sm", className: "hidden sm:inline-flex" })}>
              {t.nav.report}
            </Link>
            <MobileNav
              items={[{ href: "/report", label: t.nav.report }, ...nav, ...more]}
              labels={{ menu: t.nav.menu, close: t.nav.close }}
            />
          </div>
        </div>
      </header>
      <main id="main" className="min-h-[60vh]">
        {children}
      </main>
      <footer className="mt-20 border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div className="space-y-3">
            <Brand />
            <p className="max-w-sm text-sm text-muted">{t.footer.disclaimer}</p>
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <ShieldCheck aria-hidden className="size-4 text-brand-700" />
              {t.never}
            </p>
          </div>
          <ul className="space-y-2 text-sm">
            {[{ href: "/report", label: t.nav.report }, ...nav, ...more].map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="text-muted hover:text-ink">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/about" className="text-muted hover:text-ink">
                {t.nav.about}
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="text-muted hover:text-ink">
                {t.footer.privacy}
              </Link>
            </li>
            <li>
              <Link href="/terms" className="text-muted hover:text-ink">
                {t.footer.terms}
              </Link>
            </li>
          </ul>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 sm:flex-row">
            <div className="flex items-center gap-4" aria-label="Institutions">
              <Image src="/brand/green-emblem.png" alt="Emblem" width={40} height={40} className="size-10 rounded-full" />
              <Image
                src="/brand/police-jsl.png"
                alt="Ciidanka Booliska Jamhuuriyadda Somaliland"
                width={40}
                height={40}
                className="size-10 object-contain"
              />
              <Image
                src="/brand/immigration-sibc.png"
                alt="Somaliland Immigration and Border Control"
                width={40}
                height={40}
                className="size-10 object-contain"
              />
            </div>
            <p className="text-xs text-subtle">
              © {new Date().getFullYear()} {t.footer.rights}
              {status !== "official" ? ` · ${status === "concept" ? "Concept" : "Pilot"}` : ""}
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
