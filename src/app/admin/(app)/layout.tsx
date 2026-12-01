import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/shell";
import { requireStaffPage } from "@/server/auth/guard";

export const metadata: Metadata = {
  title: { default: "Administration", template: "%s · SLSS Admin" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireStaffPage(["user.manage", "security.read", "audit.read", "settings.manage", "category.manage"]);
  return <StaffShell actor={actor}>{children}</StaffShell>;
}
