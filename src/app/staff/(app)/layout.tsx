import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/shell";
import { requireStaffPage } from "@/server/auth/guard";

export const metadata: Metadata = {
  title: { default: "Staff", template: "%s · SLSS Staff" },
  robots: { index: false, follow: false },
};

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireStaffPage();
  return <StaffShell actor={actor}>{children}</StaffShell>;
}
