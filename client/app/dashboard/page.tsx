"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { RelayXLogo } from "@/components/Navbar";
import TelemetrySection from "@/components/dashboard/TelemetrySection";
import DispatchStudio, { DEFAULT_PAYLOADS, ResponseDetails } from "@/components/dashboard/DispatchStudio";
import QueueExplorer from "@/components/dashboard/QueueExplorer";
import JobInspectorModal from "@/components/dashboard/JobInspectorModal";
import ToastBanner, { Toast } from "@/components/dashboard/ToastBanner";
import { useJobStream } from "@/hooks/useJobStream";
import {
  relayApi,
  StatsData,
  Job,
  RecurringJobInfo,
  RateLimitConfig,
  ApiError,
  getApiBaseUrl,
} from "@/lib/api";

type DashboardTab = "overview" | "explorer" | "dispatch" | "dlq" | "schedules";

let toastCounter = 0;
function createToastId(): string {
  toastCounter += 1;
  return `toast_${toastCounter}`;
}

function getCurrentTime(): number {
  return typeof performance !== "undefined" ? performance.now() : 0;
}

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [activeStatus, setActiveStatus] = useState<string>("");
  const [stats, setStats] = useState<StatsData | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [apiOffline, setApiOffline] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("Connecting...");
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [toast, setToast] = useState<Toast | null>(null);
  const [recurringJobs, setRecurringJobs] = useState<RecurringJobInfo[]>([]);
  const [rateLimits, setRateLimits] = useState<Record<string, RateLimitConfig>>({});
  const [fullResponse, setFullResponse] = useState<ResponseDetails | null>(null);

  const [inspectJobId, setInspectJobId] = useState<string | null>(null);
  const [inspectedJob, setInspectedJob] = useState<Job | null>(null);
  const [inspectLoading, setInspectLoading] = useState<boolean>(false);

  const effectiveStatus = activeTab === "dlq" ? "dead_letter" : activeStatus;

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    relayApi.getRateLimits().then(setRateLimits).catch(() => {});
  }, []);

  const showToast = useCallback(
    (type: "success" | "error" | "info", title: string, message: string, jobId?: string) => {
      const toastObj: Toast = { id: createToastId(), type, title, message, jobId };
      setToast(toastObj);
      setTimeout(() => {
        setToast((current) => (current?.id === toastObj.id ? null : current));
      }, 5000);
    },
    []
  );

  const fmtTime = (iso?: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return (
      d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) +
      " · " +
      d.toLocaleDateString()
    );
  };

  const fetchDashboardData = useCallback(async () => {
    try {
      const [statsData, jobsData, recurringData] = await Promise.all([
        relayApi.getStats(),
        relayApi.getJobs({
          status: effectiveStatus || undefined,
          search: searchQuery.trim() || undefined,
          limit: pageSize,
          offset: (currentPage - 1) * pageSize,
        }),
        relayApi.getRecurringJobs().catch(() => []),
      ]);

      setStats(statsData);
      setJobs(jobsData.jobs);
      setTotalJobs(jobsData.total);
      setRecurringJobs(recurringData);
      setApiOffline(false);
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch {
      setApiOffline(true);
      setLastSyncedAt(`Offline (${getApiBaseUrl()})`);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [effectiveStatus, searchQuery, currentPage, pageSize]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void fetchDashboardData();
    }, 0);
    const interval = setInterval(() => {
      void fetchDashboardData();
    }, 15000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [fetchDashboardData]);

  const sseConnected = useJobStream({
    activeStatus: effectiveStatus,
    currentPage,
    pageSize,
    searchQuery,
    onJobsMutate: setJobs,
    onNewJobPrepend: (newJob) => {
      setJobs((prev) => {
        if (prev.some((j) => j.id === newJob.id)) return prev;
        return [newJob, ...prev.slice(0, pageSize - 1)];
      });
      setTotalJobs((t) => t + 1);
    },
    onStatsRefresh: () => {
      relayApi.getStats().then(setStats).catch(() => {});
    },
    onRateLimited: (jobId, throttledMs) => {
      showToast(
        "info",
        "Rate Limiter Active",
        `Job ${jobId.slice(0, 8)}… re-delayed by ${throttledMs}ms to honor throughput limits.`,
        jobId
      );
    },
  });

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    fetchDashboardData();
  };

  const handleRetryDlq = async (id: string) => {
    const startTime = getCurrentTime();
    try {
      const job = await relayApi.retryDeadLetterJob(id);
      const durationMs = Math.round(getCurrentTime() - startTime);
      setFullResponse({ status: 200, statusText: "OK", durationMs, data: job, isError: false });

      if (effectiveStatus === "dead_letter") {
        setJobs((prev) => prev.filter((j) => j.id !== id));
        setTotalJobs((t) => Math.max(0, t - 1));
      }

      showToast("success", "Job Re-queued", `Job ${id.slice(0, 8)}… moved back to pending.`, id);
      fetchDashboardData();
    } catch (err: unknown) {
      const durationMs = Math.round(getCurrentTime() - startTime);
      const status = err instanceof ApiError ? err.status : 500;
      const errorMsg = err instanceof Error ? err.message : "Failed to retry job";
      setFullResponse({ status, statusText: "Error", durationMs, data: { error: errorMsg }, isError: true });
      showToast("error", "Retry Failed", errorMsg);
    }
  };

  const handleDiscardDlq = async (id: string) => {
    const startTime = getCurrentTime();
    try {
      await relayApi.discardDeadLetterJob(id);
      const durationMs = Math.round(getCurrentTime() - startTime);
      setFullResponse({
        status: 200,
        statusText: "OK",
        durationMs,
        data: { success: true, message: `Job ${id} deleted from DLQ` },
        isError: false,
      });

      setJobs((prev) => prev.filter((j) => j.id !== id));
      setTotalJobs((t) => Math.max(0, t - 1));

      showToast("info", "Job Discarded", `Job ${id.slice(0, 8)}… removed permanently.`);
      fetchDashboardData();
    } catch (err: unknown) {
      const durationMs = Math.round(getCurrentTime() - startTime);
      const status = err instanceof ApiError ? err.status : 500;
      const errorMsg = err instanceof Error ? err.message : "Failed to discard job";
      setFullResponse({ status, statusText: "Error", durationMs, data: { error: errorMsg }, isError: true });
      showToast("error", "Delete Failed", errorMsg);
    }
  };

  const handleRemoveRecurring = async (key: string) => {
    try {
      await relayApi.removeRecurringJob(key);
      showToast("info", "Cron Cancelled", "Job scheduler removed from Redis.");
      fetchDashboardData();
    } catch (err: unknown) {
      showToast("error", "Cancel Failed", err instanceof Error ? err.message : "Failed to cancel scheduler");
    }
  };

  const handleRunRecurringNow = async (name: string) => {
    try {
      let payload: Record<string, unknown> = {};
      if (DEFAULT_PAYLOADS[name]) {
        try {
          payload = JSON.parse(DEFAULT_PAYLOADS[name]);
        } catch {
          payload = {};
        }
      }
      const result = await relayApi.createJob({ type: name, payload });
      showToast(
        "success",
        "Triggered Immediately",
        `One-off "${name}" job enqueued (${result.job?.id?.slice(0, 8)}…).`,
        result.job?.id
      );
      fetchDashboardData();
    } catch (err: unknown) {
      showToast("error", "Trigger Failed", err instanceof Error ? err.message : "Failed to trigger job");
    }
  };

  const handleOpenInspect = async (id: string) => {
    setInspectJobId(id);
    setInspectLoading(true);
    try {
      const job = await relayApi.getJobById(id);
      setInspectedJob(job);
    } catch {
      const fallback = jobs.find((j) => j.id === id);
      setInspectedJob(fallback || null);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleCloseInspect = useCallback(() => {
    setInspectJobId(null);
    setInspectedJob(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && inspectJobId) {
        handleCloseInspect();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspectJobId, handleCloseInspect]);

  const dlqCount = stats?.dead_letter.count ?? 0;

  const navItems: Array<{ id: DashboardTab; label: string; icon: string; badge?: number }> = [
    { id: "overview", label: "Overview", icon: "◫" },
    { id: "explorer", label: "Queue Explorer", icon: "☰" },
    { id: "dispatch", label: "Dispatch Job", icon: "⚡" },
    { id: "dlq", label: "Dead Letter", icon: "!", badge: dlqCount > 0 ? dlqCount : undefined },
    { id: "schedules", label: "Cron & Limits", icon: "⏱" },
  ];

  const pageMeta: Record<DashboardTab, { title: string; subtitle: string }> = {
    overview: {
      title: "Overview",
      subtitle: "Live queue health, hourly throughput, and recent background jobs",
    },
    explorer: {
      title: "Queue Explorer",
      subtitle: "Filter, search, and inspect every job across Redis and PostgreSQL",
    },
    dispatch: {
      title: "Dispatch Studio",
      subtitle: "Send webhooks, emails, delayed tasks, or cron jobs into the queue",
    },
    dlq: {
      title: "Dead Letter Queue",
      subtitle: "Inspect failed jobs, review error traces, and retry or remove them",
    },
    schedules: {
      title: "Cron & Rate Limits",
      subtitle: "Manage recurring Redis schedulers and per-job execution limits",
    },
  };

  const switchTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    setCurrentPage(1);
    if (tab !== "dlq" && tab !== "explorer") {
      setActiveStatus("");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f7f2] text-[#1a1a1a] flex">
      <ToastBanner
        toast={toast}
        onClose={() => setToast(null)}
        onFindInExplorer={(jobId) => {
          setActiveTab("explorer");
          setActiveStatus("");
          setSearchInput(jobId);
          setSearchQuery(jobId);
          setCurrentPage(1);
        }}
      />

      {/* ── Fixed Left Sidebar (Desktop) ─────────────────────────────────── */}
      <aside className="hidden lg:flex flex-col w-[236px] shrink-0 bg-[#fffcf4] border-r border-[#e1ded3] px-5 py-7 fixed top-0 bottom-0 left-0 z-20">
        <Link href="/" className="px-2">
          <RelayXLogo compact />
        </Link>

        <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-[#8e8574] mt-9 mb-3 px-2.5">
          Workspace
        </span>

        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => switchTab(item.id)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-bold transition text-left ${
                  isActive
                    ? "bg-[#ffead9] text-[#8d361a] border border-[#ebc4a9]"
                    : "text-[#6b665a] hover:bg-[#f1ecdf] hover:text-[#1a1a1a] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-4 text-center font-mono">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded bg-[#ffe3df] text-[#973b34] border border-[#dca498] font-mono text-[10px]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-5 border-t border-[#eae4d7] space-y-2.5 px-1">
          <Link
            href="/blogs"
            className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#eee5fa] border border-[#c4b5e0] text-[#513278] text-xs font-extrabold hover:bg-[#e1d3f4] transition"
          >
            <span>Engineering Blogs</span>
            <span>↗</span>
          </Link>
          <Link
            href="/"
            className="block px-2 py-1 text-xs font-semibold text-[#7d7567] hover:text-[#1a1a1a]"
          >
            ← Back to Home
          </Link>
        </div>
      </aside>

      {/* ── Workspace Body ───────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 lg:ml-[236px] flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-10 h-[74px] bg-[#fffdf8]/95 backdrop-blur-sm border-b border-[#e3ded2] px-5 sm:px-9 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="lg:hidden shrink-0">
              <RelayXLogo compact />
            </Link>
            <div className="hidden sm:flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-md bg-[#eedcc3] border border-[#dac3a5] grid place-items-center font-display font-bold text-sm">
                R
              </span>
              <span className="font-bold text-sm text-[#1a1a1a]">RelayX Engine</span>
              <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded border border-[#d4cbbd] text-[#625f58]">
                Dual-Layer
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono ${
                apiOffline
                  ? "bg-[#ffe8e2] border-[#dca498] text-[#852b21]"
                  : sseConnected
                  ? "bg-[#edf5e9] border-[#bbd1af] text-[#245a2a]"
                  : "bg-[#fff8e8] border-[#e8d49e] text-[#7a530b]"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  apiOffline ? "bg-[#973b34]" : sseConnected ? "bg-[#357546]" : "bg-[#d78b24]"
                }`}
              />
              <span>
                {apiOffline ? lastSyncedAt : sseConnected ? `Live SSE · ${lastSyncedAt}` : lastSyncedAt}
              </span>
            </div>

            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="px-3 py-1.5 rounded-lg border border-[#dcd6ca] bg-[#fffdf7] hover:border-[#1a1a1a] text-xs font-bold text-[#1a1a1a] transition"
            >
              {isRefreshing ? "Syncing..." : "Sync"}
            </button>

            <button
              onClick={() => switchTab("dispatch")}
              className="btn-primary !min-h-[38px] !px-3.5 !py-1.5 !text-xs"
            >
              <span>+ New Job</span>
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="lg:hidden bg-[#fffcf4] border-b border-[#e1ded3] px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => switchTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border ${
                activeTab === item.id
                  ? "bg-[#ffead9] text-[#8d361a] border-[#ebc4a9]"
                  : "bg-[#fffdf8] text-[#6b665a] border-[#e1ded3]"
              }`}
            >
              {item.label}
              {item.badge !== undefined ? ` (${item.badge})` : ""}
            </button>
          ))}
        </div>

        {/* Main Content */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-9 py-8 space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#9c6f3c] mb-1">
                Mission Control
              </p>
              <h1 className="font-display text-3xl font-bold text-[#1a1a1a]">
                {pageMeta[activeTab].title}
              </h1>
              <p className="text-sm text-[#625f58] mt-1">{pageMeta[activeTab].subtitle}</p>
            </div>
          </div>

          {apiOffline && (
            <div className="p-4 rounded-xl bg-[#ffe8e2] border border-[#dca498] text-sm text-[#852b21]">
              Unable to reach the RelayX API at <code className="font-mono font-bold">{getApiBaseUrl()}</code>. Make sure the backend server is running.
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <TelemetrySection
              stats={stats}
              recentJobs={jobs}
              onInspectJob={handleOpenInspect}
              onOpenExplorer={() => switchTab("explorer")}
              onOpenDlq={() => switchTab("dlq")}
              fmtTime={fmtTime}
            />
          )}

          {/* TAB 2: QUEUE EXPLORER */}
          {activeTab === "explorer" && (
            <QueueExplorer
              jobs={jobs}
              totalJobs={totalJobs}
              loading={loading}
              activeStatus={activeStatus}
              searchInput={searchInput}
              currentPage={currentPage}
              pageSize={pageSize}
              highlightedJobId={toast?.jobId}
              onStatusChange={(status) => {
                setActiveStatus(status);
                setCurrentPage(1);
              }}
              onSearchChange={setSearchInput}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              onInspectJob={handleOpenInspect}
              onRetryDlq={handleRetryDlq}
              onDiscardDlq={handleDiscardDlq}
              fmtTime={fmtTime}
            />
          )}

          {/* TAB 3: DISPATCH JOB */}
          {activeTab === "dispatch" && (
            <DispatchStudio
              rateLimits={rateLimits}
              fullResponse={fullResponse}
              onResponse={setFullResponse}
              onShowToast={showToast}
              onJobCreated={fetchDashboardData}
            />
          )}

          {/* TAB 4: DEAD LETTER QUEUE */}
          {activeTab === "dlq" && (
            <QueueExplorer
              jobs={jobs}
              totalJobs={totalJobs}
              loading={loading}
              activeStatus="dead_letter"
              searchInput={searchInput}
              currentPage={currentPage}
              pageSize={pageSize}
              highlightedJobId={toast?.jobId}
              hideStatusTabs
              emptyMessage="Dead Letter Queue is empty. No failed jobs need attention."
              onStatusChange={() => {}}
              onSearchChange={setSearchInput}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              onInspectJob={handleOpenInspect}
              onRetryDlq={handleRetryDlq}
              onDiscardDlq={handleDiscardDlq}
              fmtTime={fmtTime}
            />
          )}

          {/* TAB 5: CRON & RATE LIMITS */}
          {activeTab === "schedules" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recurring Cron Schedulers */}
              <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#eae4d7]">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#1a1a1a]">
                      Recurring Cron Schedulers
                    </h2>
                    <p className="text-xs text-[#776f62]">
                      Active repeatable schedules stored in Redis Sorted Sets
                    </p>
                  </div>
                  <button
                    onClick={() => switchTab("dispatch")}
                    className="text-xs font-extrabold text-[#b73c14] hover:underline"
                  >
                    + Add Cron
                  </button>
                </div>

                {recurringJobs.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#776f62]">
                    No active cron schedulers. Create one from Dispatch Job.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recurringJobs.map((r) => (
                      <div
                        key={r.key}
                        className="p-4 rounded-xl bg-[#f8f5ed] border border-[#e3dccf] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#1a1a1a]">
                              {r.name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#fffdf7] border border-[#dcd6ca] font-mono text-xs text-[#5d5b54]">
                              {r.pattern}
                            </span>
                          </div>
                          <div className="text-xs text-[#776f62] mt-1 font-mono">
                            Next run:{" "}
                            {r.next ? new Date(r.next).toLocaleTimeString() : "calculating..."}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleRunRecurringNow(r.name)}
                            className="px-3 py-1.5 rounded-lg bg-[#fffdf7] border border-[#dcd6ca] hover:border-[#1a1a1a] text-xs font-bold text-[#1a1a1a]"
                          >
                            Run Now
                          </button>
                          <button
                            onClick={() => handleRemoveRecurring(r.key)}
                            className="px-3 py-1.5 rounded-lg bg-[#ffe3df] border border-[#dca498] text-xs font-bold text-[#973b34]"
                          >
                            Stop
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Worker Rate Limit Policies */}
              <div className="bg-[#fffef9] border border-[#ded8cb] rounded-xl p-6 space-y-4">
                <div className="pb-3 border-b border-[#eae4d7]">
                  <h2 className="font-display text-lg font-bold text-[#1a1a1a]">
                    Worker Rate Limit Policies
                  </h2>
                  <p className="text-xs text-[#776f62]">
                    Enforced atomically in Redis Lua; excess jobs re-delay via BullMQ DelayedError
                  </p>
                </div>

                <div className="space-y-3">
                  {Object.entries(rateLimits).map(([jobType, cfg]) => (
                    <div
                      key={jobType}
                      className="p-4 rounded-xl bg-[#f8f5ed] border border-[#e3dccf] space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-[#1a1a1a]">{jobType}</span>
                        <span className="px-2.5 py-0.5 rounded bg-[#fff3d5] border border-[#e8d49e] text-xs font-mono font-bold text-[#7a530b]">
                          {cfg.max} req / {cfg.windowSeconds}s
                        </span>
                      </div>
                      <p className="text-xs text-[#625f58]">{cfg.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <JobInspectorModal
        inspectJobId={inspectJobId}
        inspectedJob={inspectedJob}
        inspectLoading={inspectLoading}
        onClose={handleCloseInspect}
        onRetryDlq={handleRetryDlq}
        onDiscardDlq={handleDiscardDlq}
        fmtTime={fmtTime}
      />
    </div>
  );
}
