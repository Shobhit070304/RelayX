"use client";

import React, { useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import AnimatedArchitecture from "@/components/AnimatedArchitecture";

interface SimEvent {
  step: string;
  detail: string;
  badge: string;
  badgeColor: string;
}

export default function LandingPage() {
  const [activeJobType, setActiveJobType] = useState<string>("send_email");
  const [simState, setSimState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [events, setEvents] = useState<SimEvent[]>([
    {
      step: "01. Dispatched",
      detail: "POST /api/jobs received. Record created in PostgreSQL with UUID correlation.",
      badge: "POSTGRES 16",
      badgeColor: "text-emerald-400 border-emerald-800/60 bg-emerald-950/40",
    },
    {
      step: "02. Enqueued",
      detail: "Pushed to BullMQ 'relayx-jobs' queue in Redis memory with jobId matching DB.",
      badge: "REDIS 7",
      badgeColor: "text-sky-400 border-sky-800/60 bg-sky-950/40",
    },
    {
      step: "03. Worker Socket",
      detail: "Pushed to worker thread via BRPOPLPUSH socket in 1.4ms (zero DB polling).",
      badge: "BULLMQ",
      badgeColor: "text-purple-400 border-purple-800/60 bg-purple-950/40",
    },
    {
      step: "04. Completed",
      detail: "Handler finished. PostgreSQL record updated to COMPLETED with execution duration.",
      badge: "SYNCED",
      badgeColor: "text-zinc-300 border-zinc-700 bg-zinc-800",
    },
  ]);

  const handleSimulate = (isFailure: boolean) => {
    setSimState("running");
    const jobId = `job_${Math.random().toString(36).substring(2, 8)}`;

    setTimeout(() => {
      if (isFailure) {
        setEvents([
          {
            step: "01. Enqueued",
            detail: `${activeJobType} written to PostgreSQL & pushed to BullMQ (ID: ${jobId})`,
            badge: "POSTGRES",
            badgeColor: "text-emerald-400 border-emerald-800/60 bg-emerald-950/40",
          },
          {
            step: "02. Dispatched",
            detail: `Claimed by Worker 1 in 1.1ms via Redis socket`,
            badge: "REDIS",
            badgeColor: "text-sky-400 border-sky-800/60 bg-sky-950/40",
          },
          {
            step: "03. Failure Caught",
            detail: `Handler simulated exception (Attempt 1/3) -> Exponential backoff delay scheduled`,
            badge: "RETRY",
            badgeColor: "text-amber-400 border-amber-800/60 bg-amber-950/40",
          },
          {
            step: "04. DLQ Quarantine",
            detail: `Max attempts reached -> Quarantined to Dead Letter Queue with full stack trace saved in PostgreSQL`,
            badge: "DLQ",
            badgeColor: "text-rose-400 border-rose-800/60 bg-rose-950/40",
          },
        ]);
        setSimState("error");
      } else {
        setEvents([
          {
            step: "01. Enqueued",
            detail: `${activeJobType} written to PostgreSQL & pushed to BullMQ (ID: ${jobId})`,
            badge: "POSTGRES",
            badgeColor: "text-emerald-400 border-emerald-800/60 bg-emerald-950/40",
          },
          {
            step: "02. Dispatched",
            detail: `Claimed by Worker 2 in 0.9ms via Redis push socket`,
            badge: "REDIS",
            badgeColor: "text-sky-400 border-sky-800/60 bg-sky-950/40",
          },
          {
            step: "03. Processing",
            detail: `Handler executing '${activeJobType}' with active timeout guard (60s limit)`,
            badge: "ACTIVE",
            badgeColor: "text-purple-400 border-purple-800/60 bg-purple-950/40",
          },
          {
            step: "04. Completed",
            detail: `Task ACK received in 180ms. PostgreSQL updated to COMPLETED with audit timestamps`,
            badge: "COMPLETED",
            badgeColor: "text-emerald-400 border-emerald-800/60 bg-emerald-950/40",
          },
        ]);
        setSimState("done");
      }
    }, 400);
  };

  return (
    <div className="relative min-h-screen bg-[#09090b] text-zinc-100 overflow-x-hidden font-sans selection:bg-zinc-800 selection:text-white">
      {/* ── Fixed Clean Navbar ──────────────────────────────────────────────── */}
      <Navbar />

      {/* ════════════════════════════════════════════════════════════════════════
          SECTION 1: HERO SECTION (ZINC THEME & LIVE FLOW SIMULATOR)
      ════════════════════════════════════════════════════════════════════════ */}
      <section className="relative pt-28 sm:pt-36 pb-20 px-4 sm:px-6 overflow-hidden">
        {/* Subtle Zinc Lighting */}
        <div className="hero-zinc-glow" />
        <div className="absolute inset-0 bg-zinc-grid pointer-events-none" />

        <div className="relative z-10 max-w-5xl mx-auto space-y-10">
          
          {/* Header Title & Subtitle */}
          <div className="text-center space-y-4 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-zinc-800 bg-zinc-900/90 text-[11px] font-mono text-zinc-300">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
              <span>DUAL-LAYER QUEUE ENGINE</span>
              <span className="text-zinc-600">/</span>
              <span className="text-zinc-400">BullMQ + Redis 7 + PostgreSQL 16</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-zinc-100 leading-[1.12]">
              Fast in-memory dispatch. <br />
              <span className="text-zinc-400">Durable database persistence.</span>
            </h1>

            <p className="text-xs sm:text-sm text-zinc-400 font-light max-w-2xl mx-auto leading-relaxed">
              RelayX dispatches background tasks to distributed workers in under 2ms using BullMQ and Redis, while keeping an immutable, ACID-compliant audit ledger in PostgreSQL.
            </p>

            {/* Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/dashboard"
                className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-zinc-100 text-zinc-950 font-semibold text-xs sm:text-sm hover:bg-white transition-all shadow-sm active:scale-95 flex items-center justify-center gap-2"
              >
                <span>Launch Dashboard</span>
                <span>→</span>
              </Link>
              <Link
                href="/blogs"
                className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-mono text-xs sm:text-sm transition-all flex items-center justify-center"
              >
                Read Engineering Blogs
              </Link>
            </div>
          </div>

          {/* Real Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono max-w-4xl mx-auto">
            <div className="p-3 rounded-lg border border-zinc-800/80 bg-zinc-900/50">
              <span className="text-[10px] text-zinc-500 uppercase block">Redis 7 Broker</span>
              <span className="text-zinc-200 font-bold text-xs mt-0.5 block">&lt; 2ms Push Dispatch</span>
            </div>
            <div className="p-3 rounded-lg border border-zinc-800/80 bg-zinc-900/50">
              <span className="text-[10px] text-zinc-500 uppercase block">PostgreSQL 16</span>
              <span className="text-zinc-200 font-bold text-xs mt-0.5 block">ACID Durable Audit</span>
            </div>
            <div className="p-3 rounded-lg border border-zinc-800/80 bg-zinc-900/50">
              <span className="text-[10px] text-zinc-500 uppercase block">Concurrency</span>
              <span className="text-zinc-200 font-bold text-xs mt-0.5 block">5 Worker Threads</span>
            </div>
            <div className="p-3 rounded-lg border border-zinc-800/80 bg-zinc-900/50">
              <span className="text-[10px] text-zinc-500 uppercase block">Fault Handling</span>
              <span className="text-zinc-200 font-bold text-xs mt-0.5 block">Backoff + Native DLQ</span>
            </div>
          </div>

          {/* Interactive Dual-Layer Flow Simulator */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 max-w-4xl mx-auto overflow-hidden shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border-b border-zinc-800 bg-zinc-950/80 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-zinc-200">Interactive Flow Simulator</span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400">Experience how the dual-layer coordinates</span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={activeJobType}
                  onChange={(e) => setActiveJobType(e.target.value)}
                  className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs focus:outline-none"
                >
                  <option value="send_email">send_email</option>
                  <option value="resize_image">resize_image</option>
                </select>

                <button
                  onClick={() => handleSimulate(false)}
                  disabled={simState === "running"}
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold transition text-xs border border-zinc-700"
                >
                  Dispatch Normal Job
                </button>

                <button
                  onClick={() => handleSimulate(true)}
                  disabled={simState === "running"}
                  className="px-2.5 py-1 rounded bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 font-semibold transition text-xs border border-rose-800/60"
                >
                  Simulate Failure
                </button>
              </div>
            </div>

            {/* Events Sequence Grid */}
            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
              {events.map((ev, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-zinc-800/80 bg-zinc-950/60 space-y-2 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-200 text-xs">{ev.step}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase border ${ev.badgeColor}`}>
                      {ev.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-sans leading-relaxed">
                    {ev.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════════
          SECTION 2: DUAL-LAYER ARCHITECTURE FLOW (EXACT STEP-BY-STEP)
      ════════════════════════════════════════════════════════════════════════ */}
      <section className="py-20 px-4 sm:px-6 border-t border-zinc-800/80">
        <div className="max-w-5xl mx-auto space-y-12">
          
          <div className="space-y-2 text-center max-w-xl mx-auto">
            <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest font-bold">
              [ Pipeline Architecture ]
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-zinc-100 tracking-tight">
              How the Dual-Layer Flow Works
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 font-light">
              Clear separation between execution velocity and state durability.
            </p>
          </div>

          {/* Interactive Animated Pipeline Circuit Visualizer */}
          <AnimatedArchitecture />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold font-mono text-zinc-500">01</span>
                <span className="px-2 py-0.5 text-[9px] font-mono rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                  DISPATCH
                </span>
              </div>
              <h3 className="text-sm font-bold text-zinc-100">Dual-Write Creation</h3>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                When `POST /api/jobs` is called, the server creates a row in PostgreSQL (`status=pending`) and simultaneously pushes the task to BullMQ with `jobId = postgresId`. Both layers share the exact same UUID.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold font-mono text-zinc-500">02</span>
                <span className="px-2 py-0.5 text-[9px] font-mono rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                  SOCKET PUSH
                </span>
              </div>
              <h3 className="text-sm font-bold text-zinc-100">Zero-Polling Worker Claim</h3>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Workers maintain open TCP sockets to Redis using blocking commands (`BRPOPLPUSH`). Tasks are claimed in sub-2ms with zero database querying and zero SQL row-lock contention.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold font-mono text-zinc-500">03</span>
                <span className="px-2 py-0.5 text-[9px] font-mono rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                  EXECUTION
                </span>
              </div>
              <h3 className="text-sm font-bold text-zinc-100">Strict Timeout Protection</h3>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Registered handler processes the payload with concurrency control. An execution timeout guard cancels runaway promises so a hung API call never permanently blocks worker capacity.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold font-mono text-zinc-500">04</span>
                <span className="px-2 py-0.5 text-[9px] font-mono rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                  AUDIT
                </span>
              </div>
              <h3 className="text-sm font-bold text-zinc-100">PostgreSQL State Sync</h3>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                On completion, error retry, or DLQ quarantine, lifecycle hooks immediately synchronize the outcome into PostgreSQL with full error stack traces and timestamps for permanent auditability.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════════
          SECTION 3: CORE ENGINE FEATURES (ONLY WHAT EXISTS)
      ════════════════════════════════════════════════════════════════════════ */}
      <section className="py-20 px-4 sm:px-6 border-t border-zinc-800/80 bg-zinc-950">
        <div className="max-w-5xl mx-auto space-y-12">
          
          <div className="space-y-2 text-center max-w-xl mx-auto">
            <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest font-bold">
              [ Engine Capabilities ]
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-zinc-100 tracking-tight">
              Built for Fault Isolation &amp; Scale
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 font-light">
              Every feature implemented is battle-tested in our worker loop.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Push Claiming</h3>
                <span className="text-[10px] font-mono text-zinc-500">&lt; 1ms Latency</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Zero database polling. Workers connect over Redis TCP sockets using atomic Lua scripts, eliminating disk I/O bottlenecks.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Priority Queues</h3>
                <span className="text-[10px] font-mono text-zinc-500">0 - 100</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Jobs with higher priority numbers are ordered higher in Redis Sorted Sets and claimed first by workers.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Exponential Backoff</h3>
                <span className="text-[10px] font-mono text-zinc-500">2^a × 1000ms</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Failed jobs retry with increasing exponential intervals plus jitter, preventing thundering herds against 3rd-party APIs.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Dead Letter Queue</h3>
                <span className="text-[10px] font-mono text-zinc-500">Fault Isolation</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Exhausted jobs are quarantined to the DLQ with full stack traces in PostgreSQL for inspection with 1-click retry.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Distributed Idempotency</h3>
                <span className="text-[10px] font-mono text-emerald-400">Redis SETNX</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Atomic in-memory distributed locks with 5-minute TTL intercept duplicate submissions in &lt; 0.5ms with 0 database load.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Real-Time Streaming</h3>
                <span className="text-[10px] font-mono text-sky-400">SSE + Pub/Sub</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Server-Sent Events backed by Redis Pub/Sub stream worker transitions directly to the browser with zero polling overhead.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Rate Limiting</h3>
                <span className="text-[10px] font-mono text-amber-400">Token Bucket</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Configurable per-job-type quotas (e.g. 5 req/s for emails) protect downstream third-party APIs from HTTP 429 throttling.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 font-mono">Recurring Cron</h3>
                <span className="text-[10px] font-mono text-violet-400">Redis ZSET</span>
              </div>
              <p className="text-xs text-zinc-400 font-light leading-relaxed">
                Native BullMQ schedulers execute periodic cron workflows (e.g. `*/5 * * * *`) without external cron daemons.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════════
          SECTION 4: ARCHITECTURE TRADE-OFFS & BLOGS CTA
      ════════════════════════════════════════════════════════════════════════ */}
      <section className="py-20 px-4 sm:px-6 border-t border-zinc-800/80">
        <div className="max-w-5xl mx-auto space-y-12">
          
          <div className="space-y-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest font-bold">
                [ Technical Papers ]
              </span>
              <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">
                Architecture Write-Ups &amp; Benchmarks
              </h2>
              <p className="text-xs text-zinc-400 font-light">
                Read our in-depth guides detailing why and how RelayX evolved.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <Link
                href="/blogs/how-the-old-flow-works"
                className="group p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/80 hover:border-zinc-700 transition block space-y-2"
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>01 · RELATIONAL</span>
                  <span>8 min</span>
                </div>
                <h3 className="text-sm font-bold text-zinc-200 group-hover:text-white transition">
                  How the Old Flow Works
                </h3>
                <p className="text-xs text-zinc-400 font-light leading-relaxed line-clamp-3">
                  Row-level locks with `SKIP LOCKED`, heartbeat loops, MVCC dead tuple churn, and why SQL queues hit limits at scale.
                </p>
                <span className="text-xs font-mono text-zinc-300 group-hover:underline block pt-1">
                  Read Guide →
                </span>
              </Link>

              <Link
                href="/blogs/how-the-new-flow-works"
                className="group p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/80 hover:border-zinc-700 transition block space-y-2"
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>02 · BULLMQ + REDIS</span>
                  <span>9 min</span>
                </div>
                <h3 className="text-sm font-bold text-zinc-200 group-hover:text-white transition">
                  How the New Flow Works
                </h3>
                <p className="text-xs text-zinc-400 font-light leading-relaxed line-clamp-3">
                  In-memory data structures, atomic Lua scripts, push sockets, and sub-millisecond worker claiming.
                </p>
                <span className="text-xs font-mono text-zinc-300 group-hover:underline block pt-1">
                  Read Guide →
                </span>
              </Link>

              <Link
                href="/blogs/how-we-migrated-from-old-to-new-method"
                className="group p-5 rounded-xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/80 hover:border-zinc-700 transition block space-y-2"
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>03 · MIGRATION</span>
                  <span>10 min</span>
                </div>
                <h3 className="text-sm font-bold text-zinc-200 group-hover:text-white transition">
                  Migrating to Dual-Layer
                </h3>
                <p className="text-xs text-zinc-400 font-light leading-relaxed line-clamp-3">
                  Combining Redis speed with PostgreSQL persistence, UUID correlation, and zero-downtime execution.
                </p>
                <span className="text-xs font-mono text-zinc-300 group-hover:underline block pt-1">
                  Read Guide →
                </span>
              </Link>
            </div>
          </div>

          {/* Quick CTA Card */}
          <div className="p-6 rounded-xl border border-zinc-800 bg-zinc-900/50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-100">Ready to test the engine?</h3>
              <p className="text-xs text-zinc-400 font-light">
                Launch the interactive Mission Control Console to dispatch jobs, trigger retries, and monitor workers.
              </p>
            </div>
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition shrink-0"
            >
              Open Dashboard Console →
            </Link>
          </div>

        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer className="border-t border-zinc-800/80 py-8 px-4 text-center text-xs font-mono text-zinc-500">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>RelayX · Distributed Job Processing Platform</div>
          <div>Node.js, TypeScript, BullMQ, Redis 7 &amp; PostgreSQL 16</div>
        </div>
      </footer>
    </div>
  );
}
