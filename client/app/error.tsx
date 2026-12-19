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
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#fffbf2] text-[#1a1a1a]">
      <div className="max-w-md w-full rounded-2xl border-2 border-[#1a1a1a] bg-[#fffdf7] p-7 space-y-4 text-center shadow-[5px_5px_0_#1a1a1a]">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#ffe3df] border-2 border-[#1a1a1a] flex items-center justify-center text-xl font-bold text-[#973b34]">
          !
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold text-[#1a1a1a]">Something went wrong</h2>
          <p className="text-sm text-[#5d5b54] leading-relaxed">
            {error.message || "An unexpected error occurred while rendering this page."}
          </p>
        </div>

        {error.digest && (
          <div className="text-xs font-mono text-[#625f58] bg-[#f8f5ed] p-2.5 rounded-lg border border-[#dcd6ca]">
            Digest: {error.digest}
          </div>
        )}

        <div className="pt-2 flex items-center justify-center gap-3">
          <button onClick={() => reset()} className="btn-primary !min-h-[40px] !px-4">
            Try Again
          </button>
          <Link href="/" className="btn-secondary !min-h-[40px] !px-4">
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
