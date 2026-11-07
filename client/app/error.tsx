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
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-neutral-950 text-neutral-200 font-sans selection:bg-amber-900/40 selection:text-white">
      <div className="max-w-md w-full rounded-xl border border-neutral-800 bg-neutral-900/60 p-6 space-y-4 text-center backdrop-blur-md shadow-2xl">
        <div className="w-12 h-12 mx-auto rounded-full bg-rose-950/60 border border-rose-800/80 flex items-center justify-center text-xl">
          ⚠️
        </div>

        <div className="space-y-1">
          <h2 className="font-tnr text-xl font-bold text-white">Application Exception</h2>
          <p className="text-xs text-neutral-400 font-light leading-relaxed">
            {error.message || "An unexpected error occurred while rendering the page."}
          </p>
        </div>

        {error.digest && (
          <div className="text-[10px] font-mono text-neutral-500 bg-neutral-950 p-2 rounded border border-neutral-800">
            Digest: {error.digest}
          </div>
        )}

        <div className="pt-2 flex items-center justify-center gap-2.5 font-mono text-xs">
          <button
            onClick={() => reset()}
            className="px-3.5 py-1.5 rounded-md bg-linear-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 text-white font-semibold transition shadow-sm font-sans"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="px-3.5 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 transition"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}

