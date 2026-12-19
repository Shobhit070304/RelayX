"use client";

import React from "react";
import { Job, StatsData, TimelineBucket } from "@/lib/api";

interface TelemetrySectionProps {
  stats: StatsData | null;
  recentJobs: Job[];
  onInspectJob: (id: string) => void;
  onOpenExplorer: () => void;
  onOpenDlq: () => void;
  fmtTime: (iso?: string | null) => string;
}

const DEFAULT_TIMELINE: TimelineBucket[] = ["-7h", "-6h", "-5h", "-4h", "-3h", "-2h", "-1h", "Now"].map(
  (label) => ({
    label,
    hour_iso: "",
    completed: 0,
    failed: 0,
    total: 0,
  })
);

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

export default function TelemetrySection({
  stats,
  recentJobs,
  onInspectJob,
  onOpenExplorer,
  onOpenDlq,
  fmtTime,
}: TelemetrySectionProps) {
  const timeline = stats?.timeline && stats.timeline.length > 0 ? stats.timeline : DEFAULT_TIMELINE;
  const maxBucketTotal = Math.max(...timeline.map((b) => b.total), 1);
  const total8hVolume = timeline.reduce((sum, b) => sum + b.total, 0);

  const total = stats?.counts.total ?? 0;
  const pending = stats?.counts.pending ?? 0;
  const processing = stats?.counts.processing ?? 0;
  const completed = stats?.counts.completed ?? 0;
  const deadLetter = stats?.counts.dead_letter ?? 0;

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  const activeWorkers = stats?.workers?.active_workers ?? 0;
  const workerConcurrency = stats?.workers?.concurrency ?? 5;

  return (
    <div className="space-y-6">
      {/* 1. Clean 4-Card Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[#776f62]">
            <span>Total Jobs</span>
            <span className="font-mono text-[11px] text-[#817767]">Ledger</span>
          </div>
          <div className="font-display text-3xl font-bold text-[#1a1a1a] mt-2.5 mb-1 tracking-tight">
            {stats ? total.toLocaleString() : "—"}
          </div>
          <div className="text-xs text-[#817767]">
            {stats?.throughput.completed_last_24h ?? 0} completed in last 24h
          </div>
        </div>

        <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[#776f62]">
            <span>Completed</span>
            <span className="w-2 h-2 rounded-full bg-[#357546]" />
          </div>
          <div className="font-display text-3xl font-bold text-[#245a2a] mt-2.5 mb-1 tracking-tight">
            {stats ? completed.toLocaleString() : "—"}
          </div>
          <div className="text-xs text-[#817767]">
            Success rate:{" "}
            <strong className="text-[#1a1a1a]">
              {stats && stats.performance.success_rate_percent !== null
                ? `${stats.performance.success_rate_percent}%`
                : "—"}
            </strong>
          </div>
        </div>

        <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[#776f62]">
            <span>Queued &amp; Active</span>
            {processing > 0 && (
              <span className="px-2 py-0.5 rounded bg-[#e3eeff] text-[#1e4d8c] text-[10px] font-mono font-bold">
                {processing} running
              </span>
            )}
          </div>
          <div className="font-display text-3xl font-bold text-[#1a1a1a] mt-2.5 mb-1 tracking-tight">
            {stats ? (pending + processing).toLocaleString() : "—"}
          </div>
          <div className="text-xs text-[#817767]">
            Avg duration:{" "}
            <strong className="text-[#1a1a1a]">
              {stats?.performance.avg_processing_time_seconds != null
                ? `${stats.performance.avg_processing_time_seconds}s`
                : "—"}
            </strong>
          </div>
        </div>

        <div
          onClick={deadLetter > 0 ? onOpenDlq : undefined}
          className={`bg-[#fffef9] border rounded-xl p-5 transition ${
            deadLetter > 0
              ? "border-[#dca498] bg-[#fffaf8] cursor-pointer hover:border-[#973b34]"
              : "border-[#ded8cb]"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-[#776f62]">
            <span>Dead Letter (DLQ)</span>
            {deadLetter > 0 && (
              <span className="text-[11px] font-extrabold text-[#973b34]">Review →</span>
            )}
          </div>
          <div
            className={`font-display text-3xl font-bold mt-2.5 mb-1 tracking-tight ${
              deadLetter > 0 ? "text-[#973b34]" : "text-[#1a1a1a]"
            }`}
          >
            {stats ? deadLetter.toLocaleString() : "—"}
          </div>
          <div className="text-xs text-[#817767]">
            {stats?.throughput.failed_last_24h ?? 0} failed in last 24h
          </div>
        </div>
      </div>

      {/* 2. Clean 2-Column Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-5">
        {/* Left: 8-Hour Throughput Chart */}
        <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1a1a1a]">
                Hourly Job Activity
              </h2>
              <p className="text-xs text-[#776f62] mt-0.5">
                Jobs recorded over the last 8 hours ({total8hVolume} total)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#71695c]">
              <span className="inline-flex items-center gap-1.5">
                <i className="w-2.5 h-2.5 rounded-xs bg-[#88ab72] inline-block" />
                Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="w-2.5 h-2.5 rounded-xs bg-[#e29f91] inline-block" />
                Dead Letter
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="w-2.5 h-2.5 rounded-xs bg-[#e7d6b3] inline-block" />
                Other
              </span>
            </div>
          </div>

          <div className="chart-grid-bars h-48 flex items-end gap-3 pt-4">
            {timeline.map((bucket) => {
              const totalPct =
                bucket.total > 0 ? Math.max(8, Math.round((bucket.total / maxBucketTotal) * 100)) : 2;
              const completedShare = bucket.total > 0 ? Math.round((bucket.completed / bucket.total) * 100) : 0;
              const failedShare = bucket.total > 0 ? Math.round((bucket.failed / bucket.total) * 100) : 0;
              const otherShare = Math.max(0, 100 - completedShare - failedShare);

              return (
                <div
                  key={bucket.label}
                  className="flex-1 h-full flex flex-col justify-end group relative"
                >
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2 left-1/2 -translate-x-1/2 bg-[#1a1a1a] text-[#fffbf2] text-[11px] font-mono px-2 py-1 rounded whitespace-nowrap pointer-events-none z-20">
                    {bucket.total} jobs ({bucket.completed} ok, {bucket.failed} dlq)
                  </div>

                  <div
                    style={{ height: `${totalPct}%` }}
                    className="w-full rounded-t-md overflow-hidden flex flex-col-reverse bg-[#efeae0]"
                  >
                    {bucket.total > 0 && (
                      <>
                        {completedShare > 0 && (
                          <div style={{ height: `${completedShare}%` }} className="w-full bg-[#88ab72]" />
                        )}
                        {failedShare > 0 && (
                          <div style={{ height: `${failedShare}%` }} className="w-full bg-[#e29f91]" />
                        )}
                        {otherShare > 0 && (
                          <div style={{ height: `${otherShare}%` }} className="w-full bg-[#e7d6b3]" />
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between gap-3 mt-2.5 text-xs font-mono text-[#8b8272]">
            {timeline.map((bucket) => (
              <span key={bucket.label} className="flex-1 text-center">
                {bucket.label}
              </span>
            ))}
          </div>
        </div>

        {/* Right: Queue Distribution & Worker Health */}
        <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1a1a1a]">
              Pipeline Breakdown
            </h2>
            <p className="text-xs text-[#776f62] mt-0.5 mb-5">
              Distribution across queue states
            </p>

            <div className="space-y-4">
              {[
                { label: "Completed", count: completed, color: "bg-[#88ab72]" },
                { label: "Pending", count: pending, color: "bg-[#e2b787]" },
                { label: "Processing", count: processing, color: "bg-[#8ab2eb]" },
                { label: "Dead Letter", count: deadLetter, color: "bg-[#e29f91]" },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-[#1a1a1a]">{item.label}</span>
                    <span className="font-mono text-[#625f58]">
                      {item.count} ({pct(item.count)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#f2eee5] rounded-full overflow-hidden">
                    <div
                      style={{ width: `${pct(item.count)}%` }}
                      className={`h-full rounded-full transition-all duration-500 ${item.color}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#eae4d7] flex items-center justify-between text-xs">
            <span className="text-[#625f58] font-semibold">Worker Heartbeat</span>
            <span
              className={`font-mono font-bold ${
                activeWorkers > 0 ? "text-[#245a2a]" : "text-[#973b34]"
              }`}
            >
              {activeWorkers > 0
                ? `● ${activeWorkers} online (${workerConcurrency} slots)`
                : "○ 0 workers detected"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Recent Jobs Preview (Spacious 5-Row Summary) */}
      <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#eae4d7] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1a1a1a]">Recent Activity</h2>
            <p className="text-xs text-[#776f62]">Latest jobs entering the pipeline</p>
          </div>
          <button
            onClick={onOpenExplorer}
            className="text-xs font-extrabold text-[#b73c14] hover:underline"
          >
            View all jobs →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e7dfd1] bg-[#fcfaf4] text-xs font-bold text-[#776f62]">
                <th className="py-3 px-6">Job ID</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Attempts</th>
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-6 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9dd]">
              {recentJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-6 text-center text-sm text-[#776f62]">
                    No jobs recorded yet. Dispatch a job to watch live execution.
                  </td>
                </tr>
              ) : (
                recentJobs.slice(0, 5).map((j) => (
                  <tr key={j.id} className="hover:bg-[#faf6ec] transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs font-bold text-[#1a1a1a]">
                      {j.id.slice(0, 12)}…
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
                    <td className="py-3.5 px-4 font-mono text-xs text-[#625f58]">
                      {j.attempts} / {j.max_attempts}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#776f62]">{fmtTime(j.created_at)}</td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        onClick={() => onInspectJob(j.id)}
                        className="text-xs font-bold text-[#1a1a1a] hover:text-[#b73c14] underline underline-offset-4"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
