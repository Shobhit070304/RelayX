"use client";

import React, { useState } from "react";
import { ApiError, RateLimitConfig, relayApi } from "@/lib/api";

export const DEFAULT_PAYLOADS: Record<string, string> = {
  send_email: '{\n  "to": "user@example.com"\n}',
  resize_image: '{\n  "url": "https://example.com/photo.jpg"\n}',
  send_webhook: '{\n  "url": "https://httpbin.org/post",\n  "method": "POST",\n  "body": { "event": "invoice.paid" }\n}',
};

export interface ResponseDetails {
  status: number;
  statusText: string;
  durationMs: number;
  data: unknown;
  isError: boolean;
  isReplay?: boolean;
}

interface DispatchStudioProps {
  rateLimits: Record<string, RateLimitConfig>;
  fullResponse: ResponseDetails | null;
  onResponse: (res: ResponseDetails | null) => void;
  onShowToast: (type: "success" | "error" | "info", title: string, message: string, jobId?: string) => void;
  onJobCreated: () => void;
}

function getCurrentTime(): number {
  return typeof performance !== "undefined" ? performance.now() : 0;
}

export default function DispatchStudio({
  rateLimits,
  fullResponse,
  onResponse,
  onShowToast,
  onJobCreated,
}: DispatchStudioProps) {
  const [selectedJobType, setSelectedJobType] = useState<string>("send_webhook");
  const [payloadJson, setPayloadJson] = useState<string>(DEFAULT_PAYLOADS["send_webhook"]);
  const [simulateFailure, setSimulateFailure] = useState<boolean>(false);
  const [maxAttempts, setMaxAttempts] = useState<number>(3);
  const [priority, setPriority] = useState<number>(10);
  const [delaySeconds, setDelaySeconds] = useState<string>("");
  const [runAt, setRunAt] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [cronSchedule, setCronSchedule] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [copiedResponse, setCopiedResponse] = useState<boolean>(false);

  const handleJobTypeChange = (type: string) => {
    setSelectedJobType(type);
    if (DEFAULT_PAYLOADS[type]) {
      setPayloadJson(DEFAULT_PAYLOADS[type]);
    }
  };

  const handleEnqueueJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    onResponse(null);
    const startTime = getCurrentTime();

    const delayNum = delaySeconds.trim() !== "" ? Number(delaySeconds) : undefined;
    const runAtStr = runAt.trim() !== "" ? new Date(runAt).toISOString() : undefined;

    if (delayNum !== undefined && runAtStr !== undefined) {
      const errMsg = "Provide either Delay (seconds) or Scheduled Run At, not both.";
      onResponse({ status: 400, statusText: "Bad Request", durationMs: 0, data: { error: errMsg }, isError: true });
      onShowToast("error", "Timing Conflict", errMsg);
      setIsSubmitting(false);
      return;
    }

    let parsedPayload: Record<string, unknown> = {};
    try {
      if (payloadJson.trim()) {
        parsedPayload = JSON.parse(payloadJson);
      }
    } catch {
      const errMsg = "Invalid JSON formatting in Payload.";
      onResponse({ status: 400, statusText: "Bad Request", durationMs: 0, data: { error: errMsg }, isError: true });
      onShowToast("error", "Invalid JSON", errMsg);
      setIsSubmitting(false);
      return;
    }

    if (simulateFailure) {
      parsedPayload.simulateFailure = true;
    }

    try {
      const result = await relayApi.createJob({
        type: selectedJobType,
        payload: parsedPayload,
        max_attempts: Number(maxAttempts),
        priority: Number(priority),
        delay_seconds: delayNum,
        run_at: runAtStr,
        idempotency_key: idempotencyKey.trim() || undefined,
        cron: cronSchedule.trim() || undefined,
      });

      const durationMs = Math.round(getCurrentTime() - startTime);
      const createdJob = result.job;
      const isReplay = result.isDuplicate;
      const isCron = Boolean(cronSchedule.trim());

      onResponse({
        status: isReplay ? 200 : 201,
        statusText: isReplay ? "OK (Replay)" : isCron ? "Scheduled" : "Created",
        durationMs,
        data: createdJob,
        isError: false,
        isReplay,
      });

      onShowToast(
        "success",
        isReplay ? "Idempotent Replay" : isCron ? "Recurring Cron Scheduled" : "Job Enqueued",
        isReplay
          ? `Returned existing job ${createdJob?.id?.slice(0, 8)}… (${createdJob?.status}).`
          : isCron
          ? `Registered "${selectedJobType}" on schedule (${cronSchedule}).`
          : `Queued "${selectedJobType}" for worker execution.`,
        isCron ? undefined : createdJob?.id
      );

      onJobCreated();
    } catch (err: unknown) {
      const durationMs = Math.round(getCurrentTime() - startTime);
      const status = err instanceof ApiError ? err.status : 500;
      const statusText = err instanceof ApiError ? err.statusText : "Error";
      const errorMsg = err instanceof Error ? err.message : "Network or server error";
      const data = err instanceof ApiError ? err.data : { error: errorMsg };

      onResponse({ status, statusText, durationMs, data, isError: true, isReplay: false });
      onShowToast("error", `Dispatch Failed (HTTP ${status})`, errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyResponseJson = () => {
    if (!fullResponse) return;
    navigator.clipboard.writeText(JSON.stringify(fullResponse.data, null, 2));
    setCopiedResponse(true);
    setTimeout(() => setCopiedResponse(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Spacious Form */}
      <div className="lg:col-span-7 bg-[#fffef9] border border-[#ded8cb] rounded-xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#eae4d7]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1a1a1a]">Dispatch a New Job</h2>
            <p className="text-xs text-[#776f62] mt-0.5">
              Submit a task to BullMQ and persist an audit row in PostgreSQL
            </p>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#f8f5ed] border border-[#dcd6ca] text-[#5d5b54]">
            POST /api/jobs
          </span>
        </div>

        <form onSubmit={handleEnqueueJob} className="space-y-5 text-sm">
          <div>
            <label className="block text-xs font-extrabold text-[#1a1a1a] mb-2">
              Job Type <span className="text-[#973b34]">*</span>
            </label>
            <select
              value={selectedJobType}
              onChange={(e) => handleJobTypeChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
            >
              <option value="send_webhook">send_webhook — Real HTTP webhook request</option>
              <option value="send_email">send_email — Simulated email delivery</option>
              <option value="resize_image">resize_image — Simulated image resize</option>
            </select>

            {rateLimits[selectedJobType] && (
              <div className="mt-2 flex items-center justify-between text-xs bg-[#f8f5ed] border border-[#e3dccf] rounded-lg px-3 py-2 text-[#5d5b54]">
                <span>
                  Rate Limit:{" "}
                  <strong className="text-[#1a1a1a]">
                    {rateLimits[selectedJobType].max} req / {rateLimits[selectedJobType].windowSeconds}s
                  </strong>
                </span>
                <span className="font-mono text-[11px] text-[#776f62]">Redis Lua limiter</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-extrabold text-[#1a1a1a] mb-1.5">
                Priority (0–100)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={priority}
                onChange={(e) => setPriority(e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
              <span className="text-[11px] text-[#776f62] mt-1 block">Higher value runs earlier</span>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#1a1a1a] mb-1.5">
                Max Attempts
              </label>
              <input
                type="number"
                min="1"
                max="25"
                value={maxAttempts}
                onChange={(e) =>
                  setMaxAttempts(e.target.value === "" ? 1 : Math.max(1, Math.min(25, Number(e.target.value))))
                }
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
              <span className="text-[11px] text-[#776f62] mt-1 block">Moves to DLQ after exhaustion</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#eee8dc]">
            <div>
              <label className="block text-xs font-extrabold text-[#1a1a1a] mb-1.5">
                Delay (Seconds, optional)
              </label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 10"
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#1a1a1a] mb-1.5">
                Run At (Future date, optional)
              </label>
              <input
                type="datetime-local"
                value={runAt}
                onChange={(e) => setRunAt(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#eee8dc] space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-[#1a1a1a]">
                Recurring Cron Expression (Optional)
              </label>
              <span className="text-[11px] font-mono text-[#776f62]">5-field cron</span>
            </div>
            <div className="flex gap-2 flex-wrap">
              {[
                { label: "One-off", val: "" },
                { label: "Every 1m", val: "*/1 * * * *" },
                { label: "Every 5m", val: "*/5 * * * *" },
                { label: "Hourly", val: "0 * * * *" },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setCronSchedule(chip.val)}
                  className={`px-3 py-1 rounded-md text-xs font-bold border transition ${
                    cronSchedule === chip.val
                      ? "bg-[#ffead9] border-[#1a1a1a] text-[#8d361a]"
                      : "bg-[#f8f5ed] border-[#dcd6ca] text-[#625f58] hover:text-[#1a1a1a]"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={cronSchedule}
              onChange={(e) => setCronSchedule(e.target.value)}
              placeholder="e.g. */5 * * * *"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
            />
          </div>

          <div className="pt-2 border-t border-[#eee8dc]">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-extrabold text-[#1a1a1a]">
                Idempotency Key (Optional)
              </label>
              <span className="text-[11px] font-mono text-[#245a2a]">Redis SETNX + DB Unique</span>
            </div>
            <input
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="e.g. order_paid_8829"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#fffefb] border-[1.5px] border-[#c8c3b9] text-[#1a1a1a] font-mono text-xs focus:outline-none focus:border-[#1a1a1a]"
            />
          </div>

          <div className="pt-2 border-t border-[#eee8dc] space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-[#1a1a1a]">Payload JSON</label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-[#973b34] bg-[#ffe8e2] px-2.5 py-1 rounded-md border border-[#dca498]">
                <input
                  type="checkbox"
                  checked={simulateFailure}
                  onChange={(e) => setSimulateFailure(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#973b34]"
                />
                <span>Simulate Handler Error</span>
              </label>
            </div>

            <textarea
              rows={5}
              value={payloadJson}
              onChange={(e) => setPayloadJson(e.target.value)}
              className="w-full p-3.5 rounded-lg bg-[#222620] border-[1.5px] border-[#1a1a1a] text-[#b3de97] font-mono text-xs focus:outline-none leading-relaxed"
            />
            <span className="text-xs text-[#776f62] block">
              {selectedJobType === "send_email" && 'Required: { "to": "user@example.com" }'}
              {selectedJobType === "resize_image" && 'Required: { "url": "https://..." }'}
              {selectedJobType === "send_webhook" &&
                'Required: { "url": "https://...", "method"?: "POST", "body"?: {...} }'}
            </span>
          </div>

          <div className="pt-2">
            <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
              <span>{isSubmitting ? "Dispatching Job..." : "Dispatch Job Request"}</span>
              <span>↗</span>
            </button>
          </div>
        </form>
      </div>

      {/* Right: Clean Response Card */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-[#222620] text-[#e6e5de] border-2 border-[#1a1a1a] rounded-xl overflow-hidden shadow-[5px_5px_0_#e4d6ba]">
          <div className="bg-[#2b2f28] px-4 py-3 flex items-center justify-between text-xs font-mono text-[#9da394]">
            <div className="flex items-center gap-2">
              <span className="text-[#c6ad82] tracking-widest">● ● ●</span>
              <span>API Response</span>
            </div>
            {fullResponse && (
              <button
                onClick={copyResponseJson}
                className="px-2 py-0.5 rounded bg-[#383d34] hover:bg-[#464c41] text-[#e6e5de] text-[11px]"
              >
                {copiedResponse ? "Copied!" : "Copy JSON"}
              </button>
            )}
          </div>

          {!fullResponse ? (
            <div className="p-8 text-center text-xs font-mono text-[#9da394] leading-relaxed">
              Submit the form on the left to inspect the real-time HTTP response, status code, and job UUID.
            </div>
          ) : (
            <div>
              <div className="px-4 py-2.5 border-b border-[#3a3f36] flex flex-wrap items-center gap-2 text-xs font-mono">
                <span
                  className={`px-2 py-0.5 rounded font-bold ${
                    fullResponse.isError
                      ? "bg-[#973b34] text-[#fffbf2]"
                      : "bg-[#357546] text-[#fffbf2]"
                  }`}
                >
                  HTTP {fullResponse.status} {fullResponse.statusText}
                </span>
                {fullResponse.isReplay && (
                  <span className="px-2 py-0.5 rounded bg-[#ffc531] text-[#1a1a1a] font-bold">
                    IDEMPOTENT REPLAY
                  </span>
                )}
                <span className="text-[#a8afa1] ml-auto">{fullResponse.durationMs}ms</span>
              </div>
              <pre className="p-4 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
                <code className={fullResponse.isError ? "text-[#ffab79]" : "text-[#b3de97]"}>
                  {JSON.stringify(fullResponse.data, null, 2)}
                </code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
