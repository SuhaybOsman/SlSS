"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function NavLink({
  href,
  children,
  className,
  exact,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  exact?: boolean;
}) {
  const path = usePathname() || "/";
  const active = exact || href === "/" ? path === href : path === href || path.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:text-ink",
        active && "font-medium text-ink",
        className,
      )}
    >
      {children}
    </Link>
  );
}
