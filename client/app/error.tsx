"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RelayX Client Error]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#09090b] text-zinc-200 font-sans selection:bg-zinc-800 selection:text-white">
      <div className="max-w-md w-full rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4 text-center backdrop-blur-md shadow-2xl">
        <div className="w-12 h-12 mx-auto rounded-full bg-rose-950/60 border border-rose-800/80 flex items-center justify-center text-xl">
          ⚠️
        </div>

        <div className="space-y-1">
          <h2 className="font-tnr text-xl font-bold text-zinc-100">Application Exception</h2>
          <p className="text-xs text-zinc-400 font-light leading-relaxed">
            {error.message || "An unexpected error occurred while rendering the page."}
          </p>
        </div>

        {error.digest && (
          <div className="text-[10px] font-mono text-zinc-500 bg-zinc-950 p-2 rounded border border-zinc-800">
            Digest: {error.digest}
          </div>
        )}

        <div className="pt-2 flex items-center justify-center gap-2.5 text-xs">
          <button
            onClick={() => reset()}
            className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold transition shadow-sm"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}

