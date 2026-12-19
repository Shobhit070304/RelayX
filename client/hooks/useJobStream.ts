"use client";

import { useEffect, useRef, useState } from "react";
import { getEventsStreamUrl, Job, JobStatus, JobStreamEvent } from "@/lib/api";

interface UseJobStreamOptions {
  activeStatus: string;
  currentPage: number;
  pageSize: number;
  searchQuery: string;
  onJobsMutate: (updater: (prev: Job[]) => Job[]) => void;
  onNewJobPrepend: (job: Job) => void;
  onStatsRefresh: () => void;
  onRateLimited: (jobId: string, throttledMs: number) => void;
}

/**
 * Maintains a single persistent EventSource SSE connection for the lifetime of the dashboard.
 * Filter/pagination state is kept in refs so changing tabs or pages never drops the stream.
 */
export function useJobStream({
  activeStatus,
  currentPage,
  pageSize,
  searchQuery,
  onJobsMutate,
  onNewJobPrepend,
  onStatsRefresh,
  onRateLimited,
}: UseJobStreamOptions): boolean {
  const [sseConnected, setSseConnected] = useState(false);

  const filterRef = useRef({ activeStatus, currentPage, pageSize, searchQuery });
  const callbacksRef = useRef({ onJobsMutate, onNewJobPrepend, onStatsRefresh, onRateLimited });
  const statsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    filterRef.current = { activeStatus, currentPage, pageSize, searchQuery };
    callbacksRef.current = { onJobsMutate, onNewJobPrepend, onStatsRefresh, onRateLimited };
  }, [activeStatus, currentPage, pageSize, searchQuery, onJobsMutate, onNewJobPrepend, onStatsRefresh, onRateLimited]);

  useEffect(() => {
    let es: EventSource | null = null;

    const scheduleStatsRefresh = () => {
      if (statsTimerRef.current) return;
      statsTimerRef.current = setTimeout(() => {
        statsTimerRef.current = null;
        callbacksRef.current.onStatsRefresh();
      }, 1200);
    };

    try {
      es = new EventSource(getEventsStreamUrl());

      es.onopen = () => setSseConnected(true);

      es.onmessage = (event) => {
        if (!event.data) return;
        try {
          const parsed: JobStreamEvent = JSON.parse(event.data);
          if (parsed.type === "connected") {
            setSseConnected(true);
            return;
          }

          if (parsed.jobId) {
            if (parsed.data && (parsed.data as { rateLimited?: boolean }).rateLimited) {
              const throttledMs = (parsed.data as { throttledMs?: number }).throttledMs || 1000;
              callbacksRef.current.onRateLimited(parsed.jobId, throttledMs);
            }

            callbacksRef.current.onJobsMutate((prev) =>
              prev.map((j) => {
                if (j.id !== parsed.jobId) return j;
                const resolvedStatus =
                  (parsed.data?.status as JobStatus) ||
                  (parsed.type === "job:completed"
                    ? "completed"
                    : parsed.type === "job:processing"
                    ? "processing"
                    : parsed.type === "job:dead_letter"
                    ? "dead_letter"
                    : j.status);

                return {
                  ...j,
                  status: resolvedStatus,
                  attempts: typeof parsed.data?.attempts === "number" ? parsed.data.attempts : j.attempts,
                  last_error:
                    typeof parsed.data?.last_error === "string"
                      ? parsed.data.last_error
                      : typeof parsed.data?.error === "string"
                      ? parsed.data.error
                      : j.last_error,
                  updated_at: parsed.timestamp || j.updated_at,
                };
              })
            );
          }

          const { activeStatus: status, currentPage: page, searchQuery: search } = filterRef.current;
          if (
            parsed.type === "job:created" &&
            (!status || status === "pending") &&
            page === 1 &&
            !search.trim() &&
            parsed.data &&
            typeof parsed.data.id === "string"
          ) {
            callbacksRef.current.onNewJobPrepend(parsed.data as unknown as Job);
          }

          scheduleStatsRefresh();
        } catch {
          // Ignore malformed event frames
        }
      };

      es.onerror = () => setSseConnected(false);
    } catch {
      // EventSource instantiation failed; sseConnected remains false
    }

    return () => {
      if (statsTimerRef.current) {
        clearTimeout(statsTimerRef.current);
        statsTimerRef.current = null;
      }
      if (es) es.close();
    };
  }, []);

  return sseConnected;
}
