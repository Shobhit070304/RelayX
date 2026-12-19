"use client";

import React, { useState } from "react";
import { Job } from "@/lib/api";

interface JobInspectorModalProps {
  inspectJobId: string | null;
  inspectedJob: Job | null;
  inspectLoading: boolean;
  onClose: () => void;
  onRetryDlq: (id: string) => void;
  onDiscardDlq: (id: string) => void;
  fmtTime: (iso?: string | null) => string;
}

export default function JobInspectorModal({
  inspectJobId,
  inspectedJob,
  inspectLoading,
  onClose,
  onRetryDlq,
  onDiscardDlq,
  fmtTime,
}: JobInspectorModalProps) {
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  if (!inspectJobId) return null;

  const copyPayload = () => {
    if (!inspectedJob?.payload) return;
    navigator.clipboard.writeText(JSON.stringify(inspectedJob.payload, null, 2));
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2000);
  };

  const copyId = () => {
    if (!inspectedJob?.id) return;
    navigator.clipboard.writeText(inspectedJob.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-100 flex items-center justify-center p-4 bg-[#14100a]/50 backdrop-blur-xs"
    >
      <div
        className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border-2 border-[#1a1a1a] bg-[#fffdf7] shadow-[8px_8px_0_#1a1a1a] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e5dfd2] bg-[#fff8ea]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-2.5 py-0.5 rounded bg-[#ffc531] border border-[#1a1a1a] text-xs font-extrabold text-[#1a1a1a]">
              Job Inspector
            </span>
            <span className="font-mono text-xs font-bold text-[#1a1a1a] truncate">
              {inspectJobId}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={copyId}
              className="px-2.5 py-1 text-xs rounded-md bg-[#fffdf7] border border-[#dcd6ca] hover:border-[#1a1a1a] font-bold text-[#1a1a1a]"
            >
              {copiedId ? "Copied!" : "Copy ID"}
            </button>
            <button
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-md border border-[#dcd6ca] hover:border-[#1a1a1a] font-bold text-[#1a1a1a]"
              title="Close (Esc)"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {inspectLoading ? (
            <div className="py-10 text-center text-[#776f62]">Loading job details...</div>
          ) : inspectedJob ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#f8f5ed] border border-[#e3dccf]">
                  <div className="text-[11px] font-bold text-[#776f62] uppercase">Status</div>
                  <div className="font-mono text-xs font-extrabold uppercase mt-1 text-[#1a1a1a]">
                    {inspectedJob.status.replace("_", " ")}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#f8f5ed] border border-[#e3dccf]">
                  <div className="text-[11px] font-bold text-[#776f62] uppercase">Type</div>
                  <div className="font-mono text-xs font-bold mt-1 text-[#1a1a1a] truncate">
                    {inspectedJob.type}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#f8f5ed] border border-[#e3dccf]">
                  <div className="text-[11px] font-bold text-[#776f62] uppercase">Priority</div>
                  <div className="font-mono text-xs font-bold mt-1 text-[#1a1a1a]">
                    {inspectedJob.priority ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#f8f5ed] border border-[#e3dccf]">
                  <div className="text-[11px] font-bold text-[#776f62] uppercase">Attempts</div>
                  <div className="font-mono text-xs font-bold mt-1 text-[#1a1a1a]">
                    {inspectedJob.attempts} / {inspectedJob.max_attempts}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-[#e7dfd1] bg-[#fffef9]">
                  <span className="text-[#776f62] block mb-0.5">Created</span>
                  <strong className="font-mono text-[#1a1a1a]">{fmtTime(inspectedJob.created_at)}</strong>
                </div>
                <div className="p-3 rounded-lg border border-[#e7dfd1] bg-[#fffef9]">
                  <span className="text-[#776f62] block mb-0.5">Started</span>
                  <strong className="font-mono text-[#1a1a1a]">
                    {inspectedJob.started_at ? fmtTime(inspectedJob.started_at) : "Not started"}
                  </strong>
                </div>
                <div className="p-3 rounded-lg border border-[#e7dfd1] bg-[#fffef9]">
                  <span className="text-[#776f62] block mb-0.5">
                    {inspectedJob.completed_at
                      ? "Completed"
                      : inspectedJob.dead_lettered_at
                      ? "Dead Lettered"
                      : "Available At"}
                  </span>
                  <strong className="font-mono text-[#1a1a1a]">
                    {fmtTime(
                      inspectedJob.completed_at ||
                        inspectedJob.dead_lettered_at ||
                        inspectedJob.available_at
                    )}
                  </strong>
                </div>
              </div>

              {inspectedJob.idempotency_key && (
                <div className="p-3 rounded-lg border border-[#e7dfd1] bg-[#f8f5ed] text-xs flex items-center justify-between">
                  <span className="font-bold text-[#625f58]">Idempotency Key</span>
                  <code className="font-mono text-[#1a1a1a] font-bold">{inspectedJob.idempotency_key}</code>
                </div>
              )}

              {inspectedJob.last_error && (
                <div className="p-4 rounded-xl bg-[#ffe8e2] border border-[#dca498] text-[#852b21] space-y-1.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider">
                    Last Execution Error
                  </div>
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all bg-[#fffbf2] p-3 rounded-lg border border-[#e8beb5]">
                    <code>{inspectedJob.last_error}</code>
                  </pre>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#625f58]">
                    Payload (JSONB)
                  </span>
                  <button
                    onClick={copyPayload}
                    className="px-2.5 py-1 text-xs rounded-md bg-[#f8f5ed] border border-[#dcd6ca] hover:border-[#1a1a1a] font-bold text-[#1a1a1a]"
                  >
                    {copiedPayload ? "Copied!" : "Copy Payload"}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#222620] text-[#b3de97] text-xs font-mono overflow-x-auto max-h-52 leading-relaxed">
                  <code>{JSON.stringify(inspectedJob.payload, null, 2)}</code>
                </pre>
              </div>
            </>
          ) : (
            <div className="py-8 text-center text-[#776f62]">Job not found.</div>
          )}
        </div>

        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#e5dfd2] bg-[#faf6ec]">
          <span className="text-xs text-[#776f62]">Press ESC to close</span>
          <div className="flex items-center gap-2.5">
            {inspectedJob?.status === "dead_letter" && (
              <>
                <button
                  onClick={() => {
                    onRetryDlq(inspectedJob.id);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 text-xs rounded-lg bg-[#eee5fa] border border-[#c4b5e0] text-[#513278] font-bold"
                >
                  Retry Job
                </button>
                <button
                  onClick={() => {
                    onDiscardDlq(inspectedJob.id);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 text-xs rounded-lg bg-[#ffe3df] border border-[#dca498] text-[#973b34] font-bold"
                >
                  Delete Job
                </button>
              </>
            )}
            <button
              onClick={onClose}
              className="px-4 py-1.5 text-xs rounded-lg bg-[#fffdf7] border border-[#dcd6ca] hover:border-[#1a1a1a] font-bold text-[#1a1a1a]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
