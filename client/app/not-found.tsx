import React from "react";
import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#09090b] text-zinc-200 font-sans selection:bg-zinc-800 selection:text-white">
      <div className="max-w-md w-full rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4 text-center backdrop-blur-md shadow-2xl">
        <div className="flex items-center justify-center gap-2">
          <Image src="/logo.svg" alt="RelayX" width={24} height={24} className="h-6 w-auto" />
          <span className="font-tnr text-lg font-bold text-zinc-100">RelayX</span>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest font-bold">
            404 — Not Found
          </div>
          <h1 className="font-tnr text-2xl font-bold text-zinc-100">Route Does Not Exist</h1>
          <p className="text-xs text-zinc-400 font-light leading-relaxed">
            The page or resource you requested could not be located in the RelayX platform.
          </p>
        </div>

        <div className="pt-2 flex items-center justify-center gap-2.5 text-xs">
          <Link
            href="/"
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition"
          >
            ← Home
          </Link>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold transition shadow-sm"
          >
            Open Dashboard →
          </Link>
        </div>
      </div>
    </div>
  );
}

