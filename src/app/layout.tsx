import type { Metadata, Viewport } from "next";
import { getLang } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SLSS — Somaliland Scam Shield", template: "%s · SLSS" },
  description: "Report scams, check phone numbers and mobile-money accounts before you pay, and read public scam alerts.",
  icons: { icon: "/brand/icon-64.png", apple: "/brand/icon-180.png" },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#0a6638", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
