"use client";

import React from "react";
import { Job } from "@/lib/api";

interface QueueExplorerProps {
  jobs: Job[];
  totalJobs: number;
  loading: boolean;
  activeStatus: string;
  searchInput: string;
  currentPage: number;
  pageSize: number;
  highlightedJobId?: string;
  hideStatusTabs?: boolean;
  emptyMessage?: string;
  onStatusChange: (status: string) => void;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onInspectJob: (id: string) => void;
  onRetryDlq: (id: string) => void;
  onDiscardDlq: (id: string) => void;
  fmtTime: (iso?: string | null) => string;
}

function getStatusPill(status: Job["status"]) {
  switch (status) {
    case "completed":
      return "bg-[#ddf1d9] text-[#245a2a] border-[#75976e]";
    case "processing":
      return "bg-[#e3eeff] text-[#1e4d8c] border-[#8ab2eb]";
    case "dead_letter":
      return "bg-[#ffe3df] text-[#973b34] border-[#dca498]";
    default:
      return "bg-[#fff3d5] text-[#7a530b] border-[#e8d49e]";
  }
}

export default function QueueExplorer({
  jobs,
  totalJobs,
  loading,
  activeStatus,
  searchInput,
  currentPage,
  pageSize,
  highlightedJobId,
  hideStatusTabs = false,
  emptyMessage = "No background jobs match your filter.",
  onStatusChange,
  onSearchChange,
  onPageChange,
  onPageSizeChange,
  onInspectJob,
  onRetryDlq,
  onDiscardDlq,
  fmtTime,
}: QueueExplorerProps) {
  const totalPages = Math.max(1, Math.ceil(totalJobs / pageSize));
  const startItem = totalJobs === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalJobs);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {!hideStatusTabs ? (
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { label: "All", value: "" },
              { label: "Pending", value: "pending" },
              { label: "Processing", value: "processing" },
              { label: "Completed", value: "completed" },
              { label: "Dead Letter", value: "dead_letter" },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => onStatusChange(tab.value)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                  activeStatus === tab.value
                    ? "bg-[#ffead9] border-[#1a1a1a] text-[#8d361a]"
                    : "bg-[#fffef9] border-[#dcd6ca] text-[#625f58] hover:text-[#1a1a1a]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs font-bold text-[#973b34]">
            Showing failed jobs quarantined after exhausting max attempts
          </div>
        )}

        <div className="w-full sm:w-64 relative">
          <input
            type="text"
            placeholder="Search job ID, type, or error..."
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-xs text-[#1a1a1a] placeholder-[#8b8272] focus:outline-none focus:border-[#1a1a1a] pr-8"
          />
          {searchInput && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#776f62] hover:text-[#1a1a1a] text-xs font-bold"
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Spacious Data Table */}
      <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e7dfd1] bg-[#fcfaf4] text-xs font-bold text-[#776f62]">
                <th className="py-3.5 px-5">Job ID</th>
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Attempts</th>
                <th className="py-3.5 px-4">Last Error</th>
                <th className="py-3.5 px-4">Created</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9dd]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#776f62]">
                    Loading queue records...
                  </td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#776f62]">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                jobs.map((j) => {
                  const isHighlighted = highlightedJobId === j.id;
                  return (
                    <tr
                      key={j.id}
                      className={`transition-colors ${
                        isHighlighted ? "bg-[#fff4dc]" : "hover:bg-[#faf6ec]"
                      }`}
                    >
                      <td
                        className="py-3.5 px-5 font-mono text-xs font-bold text-[#1a1a1a] cursor-pointer hover:text-[#b73c14]"
                        onClick={() => onInspectJob(j.id)}
                      >
                        {j.id.slice(0, 10)}…
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#4a4a4a]">{j.type}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-mono font-bold uppercase ${getStatusPill(
                            j.status
                          )}`}
                        >
                          {j.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#625f58]">{j.priority ?? 0}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#625f58]">
                        {j.attempts} / {j.max_attempts}
                      </td>
                      <td
                        className="py-3.5 px-4 text-xs text-[#852b21] max-w-[200px] truncate font-mono"
                        title={j.last_error || ""}
                      >
                        {j.last_error || <span className="text-[#a39b8b]">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#776f62] whitespace-nowrap">
                        {fmtTime(j.created_at)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => onInspectJob(j.id)}
                            className="px-2.5 py-1 rounded-md border border-[#dcd6ca] bg-[#fffdf7] hover:border-[#1a1a1a] text-xs font-bold text-[#1a1a1a] transition"
                          >
                            Inspect
                          </button>
                          {j.status === "dead_letter" && (
                            <>
                              <button
                                onClick={() => onRetryDlq(j.id)}
                                className="px-2.5 py-1 rounded-md border border-[#c4b5e0] bg-[#eee5fa] hover:bg-[#e1d3f4] text-xs font-bold text-[#513278] transition"
                              >
                                Retry
                              </button>
                              <button
                                onClick={() => onDiscardDlq(j.id)}
                                className="px-2.5 py-1 rounded-md border border-[#dca498] bg-[#ffe3df] hover:bg-[#ffd2cc] text-xs font-bold text-[#973b34] transition"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-[#fcfaf4] border-t border-[#e7dfd1] text-xs">
          <div className="flex items-center gap-3 text-[#625f58]">
            <span>
              Showing <strong className="text-[#1a1a1a]">{startItem}</strong>–
              <strong className="text-[#1a1a1a]">{endItem}</strong> of{" "}
              <strong className="text-[#1a1a1a]">{totalJobs}</strong> jobs
            </span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="px-2 py-1 rounded-md bg-[#fffefb] border border-[#c8c3b9] text-xs text-[#1a1a1a]"
            >
              <option value={5}>5 / page</option>
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1 || loading}
              className="px-3 py-1.5 rounded-md border border-[#dcd6ca] bg-[#fffdf7] text-[#1a1a1a] font-bold disabled:opacity-40"
            >
              ‹ Prev
            </button>
            <span className="px-3 font-mono text-[#625f58]">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage >= totalPages || loading}
              className="px-3 py-1.5 rounded-md border border-[#dcd6ca] bg-[#fffdf7] text-[#1a1a1a] font-bold disabled:opacity-40"
            >
              Next ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
