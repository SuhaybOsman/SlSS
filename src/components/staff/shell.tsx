import Link from "next/link";
import {
  BarChart3,
  Bell,
  FileStack,
  FolderKanban,
  Gauge,
  KeyRound,
  ListChecks,
  Megaphone,
  ScrollText,
  Settings,
  ShieldAlert,
  Tags,
  Users,
  Send,
} from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { NavLink } from "@/components/layout/nav-link";
import type { Actor } from "@/server/auth/session";
import { can, canAny, type Permission } from "@/server/auth/rbac";
import { LogoutButton } from "./logout-button";
import { StaffProvider } from "./staff-context";

type Item = { href: string; label: string; icon: React.ReactNode; perms?: Permission[] };

const STAFF: Item[] = [
  { href: "/staff", label: "Overview", icon: <Gauge aria-hidden className="size-4" /> },
  { href: "/staff/reports", label: "Report queue", icon: <FileStack aria-hidden className="size-4" />, perms: ["report.read"] },
  {
    href: "/staff/cases",
    label: "Cases",
    icon: <FolderKanban aria-hidden className="size-4" />,
    perms: ["case.read.assigned", "case.read.all"],
  },
  {
    href: "/staff/referrals",
    label: "Referral approvals",
    icon: <Send aria-hidden className="size-4" />,
    perms: ["referral.approve"],
  },
  {
    href: "/staff/alerts",
    label: "Public alerts",
    icon: <Megaphone aria-hidden className="size-4" />,
    perms: ["alert.draft", "alert.approve"],
  },
  {
    href: "/staff/identifiers",
    label: "Numbers & accounts",
    icon: <ListChecks aria-hidden className="size-4" />,
    perms: ["identifier.publish"],
  },
  { href: "/staff/intel", label: "Intelligence", icon: <BarChart3 aria-hidden className="size-4" />, perms: ["intel.read"] },
];
const ADMIN: Item[] = [
  { href: "/admin", label: "System health", icon: <Gauge aria-hidden className="size-4" />, perms: ["security.read"] },
  { href: "/admin/users", label: "Users", icon: <Users aria-hidden className="size-4" />, perms: ["user.manage"] },
  {
    href: "/admin/roles",
    label: "Roles & permissions",
    icon: <KeyRound aria-hidden className="size-4" />,
    perms: ["user.manage"],
  },
  {
    href: "/admin/categories",
    label: "Scam categories",
    icon: <Tags aria-hidden className="size-4" />,
    perms: ["category.manage"],
  },
  {
    href: "/admin/security",
    label: "Security events",
    icon: <ShieldAlert aria-hidden className="size-4" />,
    perms: ["security.read"],
  },
  { href: "/admin/audit", label: "Audit log", icon: <ScrollText aria-hidden className="size-4" />, perms: ["audit.read"] },
  { href: "/admin/settings", label: "Settings", icon: <Settings aria-hidden className="size-4" />, perms: ["settings.manage"] },
];

export function StaffShell({ actor, children }: { actor: Actor; children: React.ReactNode }) {
  const visible = (items: Item[]) => items.filter((i) => !i.perms || canAny(actor, i.perms));
  const staffItems = visible(STAFF).filter(
    (i) => i.href !== "/staff" || can(actor, "report.read") || can(actor, "case.read.assigned") || can(actor, "intel.read"),
  );
  const adminItems = visible(ADMIN);
  return (
    <StaffProvider value={{ csrf: actor.csrfToken, userId: actor.userId, permissions: [...actor.permissions] }}>
      <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr]">
        <aside className="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
          <div className="flex h-16 items-center px-4">
            <Brand href={staffItems.length ? "/staff" : "/admin"} subtitle="Internal · restricted" />
          </div>
          <nav aria-label="Staff" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
            {staffItems.map((i) => (
              <NavLink key={i.href} href={i.href} exact={i.href === "/staff"} className="flex items-center gap-2">
                {i.icon}
                {i.label}
              </NavLink>
            ))}
            {adminItems.length ? (
              <p className="hidden px-3 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-subtle lg:block">
                Administration
              </p>
            ) : null}
            {adminItems.map((i) => (
              <NavLink key={i.href} href={i.href} exact={i.href === "/admin"} className="flex items-center gap-2">
                {i.icon}
                {i.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          <header className="flex h-16 items-center justify-between gap-4 border-b border-line bg-surface px-4 lg:px-8">
            <p className="hidden text-xs text-subtle sm:block">Authorised use only. All activity is recorded.</p>
            <div className="flex items-center gap-3">
              <Link href="/staff" className="text-muted hover:text-ink" aria-label="Notifications">
                <Bell aria-hidden className="size-4" />
              </Link>
              <div className="text-right leading-tight">
                <p className="text-sm font-medium">{actor.fullName}</p>
                <p className="text-xs text-subtle">
                  {actor.staffId} · {actor.roles.join(", ")}
                </p>
              </div>
              <LogoutButton />
            </div>
          </header>
          <main className="px-4 py-6 lg:px-8">{children}</main>
        </div>
      </div>
    </StaffProvider>
  );
}
