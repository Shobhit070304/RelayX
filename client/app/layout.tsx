import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RelayX — Reliable Background Job Processing",
  description:
    "Dual-layer background job platform built with BullMQ, Redis, and PostgreSQL for retries, webhooks, cron schedules, and dead-letter recovery.",
  icons: {
    icon: "/logo.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#fffbf2] text-[#1a1a1a] selection:bg-[#ff6b35]/20 selection:text-[#1a1a1a]"
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}
