import React from "react";
import Link from "next/link";
import { RelayXLogo } from "@/components/Navbar";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#fffbf2] text-[#1a1a1a]">
      <div className="max-w-md w-full rounded-2xl border-2 border-[#1a1a1a] bg-[#fffdf7] p-8 space-y-5 text-center shadow-[6px_6px_0_#1a1a1a]">
        <div className="flex justify-center">
          <RelayXLogo />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#9c6f3c]">
            404 · A little off the queue
          </p>
          <h1 className="font-display text-3xl font-bold text-[#1a1a1a]">
            This route doesn&apos;t lead anywhere.
          </h1>
          <p className="text-sm text-[#5d5b54] leading-relaxed">
            Let&apos;s get you back to somewhere useful.
          </p>
        </div>

        <div className="pt-1 flex items-center justify-center gap-3">
          <Link href="/" className="btn-secondary !min-h-[42px] !px-4">
            ← Home
          </Link>
          <Link href="/dashboard" className="btn-primary !min-h-[42px] !px-4">
            Open Console →
          </Link>
        </div>
      </div>
    </div>
  );
}
