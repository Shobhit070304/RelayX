import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RelayX — High-Performance Distributed Job Engine",
  description: "Postgres-backed distributed job processing engine with retries, dead-letter queues, and idempotency guarantees.",
  icons: {
    icon: "/logo.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="dark h-full antialiased"
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-neutral-950 text-neutral-100 font-sans selection:bg-neutral-800 selection:text-neutral-100"
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}

