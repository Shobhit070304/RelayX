"use client";

import React from "react";

export interface Toast {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message: string;
  jobId?: string;
}

interface ToastBannerProps {
  toast: Toast | null;
  onClose: () => void;
  onFindInExplorer: (jobId: string) => void;
}

export default function ToastBanner({ toast, onClose, onFindInExplorer }: ToastBannerProps) {
  if (!toast) return null;

  const borderAccent =
    toast.type === "error"
      ? "border-l-[#b74c43] bg-[#fdf8f7] text-[#73221b]"
      : toast.type === "success"
      ? "border-l-[#4f9258] bg-[#f8faf8] text-[#28442e]"
      : "border-l-[#ff6b35] bg-[#fffdf7] text-[#1a1a1a]";

  return (
    <div
      className={`fixed bottom-5 right-5 z-200 max-w-sm w-full rounded-xl border border-[#dcd6ca] border-l-4 shadow-[4px_4px_0_#1a1a1a] p-4 space-y-2 ${borderAccent}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold">
            {toast.type === "success" ? "✓" : toast.type === "error" ? "!" : "ℹ"}
          </span>
          <span className="font-display font-bold text-sm text-[#1a1a1a]">{toast.title}</span>
        </div>
        <button
          onClick={onClose}
          className="text-[#776f62] hover:text-[#1a1a1a] transition font-bold text-sm px-1"
          aria-label="Dismiss notification"
        >
          ✕
        </button>
      </div>

      <p className="text-xs leading-relaxed opacity-90">{toast.message}</p>

      {toast.jobId && (
        <div className="flex items-center justify-between pt-2 border-t border-[#e7dfd1] text-xs font-mono">
          <span className="text-[#625f58]">
            ID: <strong className="text-[#1a1a1a]">{toast.jobId.slice(0, 8)}…</strong>
          </span>
          <button
            onClick={() => onFindInExplorer(toast.jobId!)}
            className="font-sans font-extrabold text-[#b73c14] hover:underline"
          >
            Inspect in Explorer →
          </button>
        </div>
      )}
    </div>
  );
}
