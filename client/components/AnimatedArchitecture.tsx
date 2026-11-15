"use client";

import React, { useState, useEffect, useRef } from "react";

interface PipelineStep {
  id: number;
  label: string;
  component: string;
  techBadge: string;
  badgeStyle: string;
  description: string;
  metric: string;
  log: string;
}

const PIPELINE_STEPS: PipelineStep[] = [
  {
    id: 0,
    label: "01. Enqueue Dispatch",
    component: "Producer Client & HTTP Gateway",
    techBadge: "Express 5",
    badgeStyle: "text-amber-300 border-amber-800/80 bg-amber-950/40",
    description: "Client submits POST /api/jobs. Payload schema is validated and UUID generated.",
    metric: "Latency: < 0.8ms",
    log: "POST /api/jobs -> HTTP 201 Created (Correlation UUID: 9bf3a-...) with status PENDING",
  },
  {
    id: 1,
    label: "02. Atomic Deduplication",
    component: "Distributed Idempotency Lock",
    techBadge: "Redis SETNX",
    badgeStyle: "text-emerald-400 border-emerald-800/80 bg-emerald-950/40",
    description: "Redis SETNX checks memory lock with 5-minute TTL. Intercepts duplicates with 0 DB queries.",
    metric: "Lock Check: 0.2ms",
    log: "SETNX lock:idempotency:tx_9811 EX 300 -> LOCK_ACQUIRED (No duplicate detected)",
  },
  {
    id: 2,
    label: "03. Dual Persistence Sync",
    component: "Redis In-Memory Queue & PostgreSQL DB",
    techBadge: "BullMQ + PG 16",
    badgeStyle: "text-sky-300 border-sky-800/80 bg-sky-950/40",
    description: "Simultaneous write: BullMQ stores job in Redis memory while PostgreSQL records the audit row.",
    metric: "Shared UUID Sync",
    log: "INSERT INTO jobs (...) + BullMQ.add('relayx-jobs', payload, { priority: 10, attempts: 3 })",
  },
  {
    id: 3,
    label: "04. Socket Claim & Execution",
    component: "Worker Fleet & Token Bucket",
    techBadge: "Concurrency 5",
    badgeStyle: "text-purple-300 border-purple-800/80 bg-purple-950/40",
    description: "Workers claim via BRPOPLPUSH push socket. Token bucket enforces per-type throughput limits.",
    metric: "Worker Push: 1.1ms",
    log: "Worker-3 claimed job via Redis socket -> Rate limit check passed (5 req/s) -> Running handler",
  },
  {
    id: 4,
    label: "05. Live SSE Broadcast",
    component: "Pub/Sub Bus & Real-Time Stream",
    techBadge: "SSE + Pub/Sub",
    badgeStyle: "text-emerald-300 border-emerald-800/80 bg-emerald-950/40",
    description: "Worker emits completion. Standalone Redis Pub/Sub subscriber broadcasts SSE event to browser.",
    metric: "SSE Push: < 2ms",
    log: "PUBLISH relayx:events '{\"type\":\"job:completed\",\"jobId\":\"9bf3a-...\"}' -> UI updated in-place",
  },
];

export default function AnimatedArchitecture() {
  const [activeStep, setActiveStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [pulseCount, setPulseCount] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-advance loop when playing
  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setActiveStep((prev) => {
        const next = (prev + 1) % PIPELINE_STEPS.length;
        if (next === 0) setPulseCount((c) => c + 1);
        return next;
      });
    }, 2400);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying]);

  const handleStepClick = (index: number) => {
    setActiveStep(index);
    setIsPlaying(false);
  };

  const handleTriggerPulse = () => {
    setActiveStep(0);
    setIsPlaying(true);
    setPulseCount((c) => c + 1);
  };

  const current = PIPELINE_STEPS[activeStep];

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 backdrop-blur-md overflow-hidden shadow-2xl">
      {/* ── Control Header ────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-zinc-800/80 bg-zinc-950/70 font-mono text-xs">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {isPlaying ? (
              <>
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </>
            ) : (
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-zinc-600" />
            )}
          </span>
          <span className="font-bold text-zinc-200">Interactive Pipeline Circuit Visualizer</span>
          <span className="text-zinc-600">·</span>
          <span className={`text-[11px] ${isPlaying ? "text-emerald-400 font-bold" : "text-zinc-500"}`}>
            {isPlaying ? `Running Cycle #${pulseCount || 1}` : "Stopped (Click to Run)"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (!isPlaying && pulseCount === 0) setPulseCount(1);
              setIsPlaying(!isPlaying);
            }}
            className={`px-3 py-1 rounded font-semibold text-xs border transition flex items-center gap-1.5 ${
              isPlaying
                ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700"
                : "bg-emerald-950/80 hover:bg-emerald-900 border-emerald-700 text-emerald-300 font-bold shadow-sm"
            }`}
          >
            <span>{isPlaying ? "⏸ Pause" : "▶ Run Animation"}</span>
          </button>
          <button
            onClick={handleTriggerPulse}
            className="px-2.5 py-1 rounded bg-linear-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 text-white font-semibold text-xs transition shadow-sm flex items-center gap-1"
          >
            <span>⚡ Trigger Cycle</span>
          </button>
        </div>
      </div>

      {/* ── Pipeline Stage Navigation Strip ───────────────────────────────── */}
      <div className="p-4 sm:p-6 space-y-6">
        
        {/* Nodes Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
          {PIPELINE_STEPS.map((step, idx) => {
            const isActive = activeStep === idx;
            const isPassed = activeStep > idx;

            return (
              <div
                key={step.id}
                onClick={() => handleStepClick(idx)}
                className={`relative p-3.5 rounded-xl border cursor-pointer transition-all duration-300 flex flex-col justify-between space-y-2.5 ${
                  isActive
                    ? "bg-zinc-900 border-amber-500/80 shadow-lg shadow-amber-500/10 scale-[1.02] ring-1 ring-amber-500/50"
                    : isPassed
                    ? "bg-zinc-950/80 border-emerald-900/60 text-zinc-300"
                    : "bg-zinc-950/40 border-zinc-800/80 text-zinc-500 hover:border-zinc-700 hover:text-zinc-400"
                }`}
              >
                {/* Active Indicator Top Tag */}
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-bold ${isActive ? "text-amber-400" : isPassed ? "text-emerald-400" : "text-zinc-500"}`}>
                    {step.label}
                  </span>
                  <span className={`text-[9px] px-1.5 py-0.2 rounded border font-mono ${step.badgeStyle}`}>
                    {step.techBadge}
                  </span>
                </div>

                {/* Node Title */}
                <div>
                  <h4 className={`text-xs font-bold leading-tight ${isActive ? "text-white" : isPassed ? "text-zinc-200" : "text-zinc-400"}`}>
                    {step.component}
                  </h4>
                  <p className="text-[10px] text-zinc-400 font-sans mt-1 line-clamp-2 leading-relaxed">
                    {step.description}
                  </p>
                </div>

                {/* Bottom Metric & Active Ping */}
                <div className="flex items-center justify-between pt-1 border-t border-zinc-800/60 text-[9px]">
                  <span className={isActive ? "text-amber-300 font-bold" : "text-zinc-500"}>
                    {step.metric}
                  </span>
                  {isActive && (
                    <span className="flex items-center gap-1 text-amber-400 font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                      ACTIVE
                    </span>
                  )}
                  {isPassed && (
                    <span className="text-emerald-400 font-bold">
                      ✓ PASS
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Visual Flow Diagram: Redis & DB Split Circuit ─────────────────── */}
        <div className="p-4 sm:p-5 rounded-xl border border-zinc-800/80 bg-zinc-950/80 space-y-4 font-mono text-xs">
          
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 border-b border-zinc-800/70 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-zinc-400 font-bold">Current Active Component:</span>
              <span className="px-2 py-0.5 rounded bg-zinc-800 text-white font-bold border border-zinc-700">
                {current.component}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded bg-amber-400" />
                In-Memory Fast Path
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded bg-sky-400" />
                PostgreSQL ACID Path
              </span>
            </div>
          </div>

          {/* Dual Flow Circuit Visual */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            
            {/* Step 1 & 2 Node: Producer & Deduplication */}
            <div className={`p-4 rounded-lg border transition-all ${activeStep <= 1 ? "bg-amber-950/20 border-amber-600/70" : "bg-zinc-900/40 border-zinc-800"}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 uppercase font-bold">Ingress Stage</span>
                <span className="text-[10px] text-amber-400 font-bold">&lt; 1ms Ingress</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-white font-bold">
                  <span>⚡ Express 5 API</span>
                  <span className="text-zinc-500">→</span>
                  <span className="text-emerald-400">SETNX Check</span>
                </div>
                <p className="text-[11px] text-zinc-400 font-sans leading-relaxed">
                  Generates deterministic UUID &amp; applies 5-minute atomic memory lock to reject duplicate requests.
                </p>
              </div>
            </div>

            {/* Step 3: Dual Persistence Hub (Redis + Postgres) */}
            <div className={`p-4 rounded-lg border transition-all ${activeStep === 2 ? "bg-sky-950/30 border-sky-500 shadow-md ring-1 ring-sky-500/50" : "bg-zinc-900/40 border-zinc-800"}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 uppercase font-bold">Dual Storage Core</span>
                <span className="text-[10px] text-sky-400 font-bold">Zero-Locking</span>
              </div>
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-red-400 font-bold block">Redis 7 + BullMQ</span>
                    <span className="text-zinc-500 text-[9px]">Priority ZSET</span>
                  </div>
                  <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-sky-400 font-bold block">PostgreSQL 16</span>
                    <span className="text-zinc-500 text-[9px]">ACID Row + JSONB</span>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-400 font-sans leading-relaxed">
                  Workers claim from Redis memory without database table contention or dead tuple overhead.
                </p>
              </div>
            </div>

            {/* Step 4 & 5: Worker Fleet & SSE Stream */}
            <div className={`p-4 rounded-lg border transition-all ${activeStep >= 3 ? "bg-emerald-950/20 border-emerald-600/70" : "bg-zinc-900/40 border-zinc-800"}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 uppercase font-bold">Egress &amp; Stream</span>
                <span className="text-[10px] text-emerald-400 font-bold">Real-Time</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-white font-bold">
                  <span className="text-purple-300">5x Workers</span>
                  <span className="text-zinc-500">→</span>
                  <span className="text-emerald-400">SSE Stream</span>
                </div>
                <p className="text-[11px] text-zinc-400 font-sans leading-relaxed">
                  Processes task with concurrency control, then publishes event to browser through Server-Sent Events.
                </p>
              </div>
            </div>

          </div>

          {/* Live System Log Box */}
          <div className="p-3 rounded-lg bg-black/60 border border-zinc-800/90 font-mono text-[11px] space-y-1">
            <div className="flex items-center justify-between text-zinc-500 text-[9px] uppercase font-bold">
              <span>Telemetry Terminal Trace</span>
              <span className="text-emerald-400">● LIVE BUFFER</span>
            </div>
            <div className="text-emerald-400 overflow-x-auto whitespace-pre">
              <code>{`> [T+${activeStep * 300}ms] ` + current.log}</code>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
