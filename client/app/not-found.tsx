import React from "react";
import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-neutral-950 text-neutral-200 font-sans selection:bg-amber-900/40 selection:text-white">
      <div className="max-w-md w-full rounded-xl border border-neutral-800 bg-neutral-900/60 p-6 space-y-4 text-center backdrop-blur-md shadow-2xl">
        <div className="flex items-center justify-center gap-2">
          <Image src="/logo.svg" alt="RelayX" width={24} height={24} className="h-6 w-auto" />
          <span className="font-tnr text-lg font-bold text-white">RelayX</span>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-mono text-amber-500 uppercase tracking-widest font-bold">
            404 — Not Found
          </div>
          <h1 className="font-tnr text-2xl font-bold text-white">Route Does Not Exist</h1>
          <p className="text-xs text-neutral-400 font-light leading-relaxed">
            The page or resource you requested could not be located in the RelayX platform.
          </p>
        </div>

        <div className="pt-2 flex items-center justify-center gap-2.5 font-mono text-xs">
          <Link
            href="/"
            className="px-3.5 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 transition"
          >
            ← Home
          </Link>
          <Link
            href="/dashboard"
            className="px-3.5 py-1.5 rounded-md bg-linear-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 text-white font-semibold transition shadow-sm font-sans"
          >
            Console Workspace →
          </Link>
        </div>
      </div>
    </div>
  );
}

