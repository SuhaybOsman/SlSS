import type { Metadata } from "next";
import { Brand } from "@/components/layout/brand";

export const metadata: Metadata = { title: "Staff sign-in", robots: { index: false, follow: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <Brand href="/staff/login" subtitle="Internal · restricted" />
        {children}
        <p className="text-xs leading-relaxed text-subtle">
          This system is for authorised personnel only. Access and every action are recorded. Unauthorised access is an offence.
          SLSS staff will never ask you for your password or verification code.
        </p>
      </div>
    </div>
  );
}
