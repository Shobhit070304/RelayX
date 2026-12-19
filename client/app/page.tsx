"use client";

import React, { useState } from "react";
import Link from "next/link";
import Navbar, { RelayXLogo } from "@/components/Navbar";

type DemoOutcome = "completed" | "dead_letter";

export default function LandingPage() {
  const [demoOutcome, setDemoOutcome] = useState<DemoOutcome>("completed");

  return (
    <div className="min-h-screen flex flex-col bg-[#fffbf2] text-[#1a1a1a]">
      <Navbar />

      <main className="flex-1">
        {/* ── 1. HERO SECTION ─────────────────────────────────────────────── */}
        <section className="max-w-[1240px] mx-auto px-5 sm:px-10 pt-14 pb-20 lg:pt-20 lg:pb-24 grid grid-cols-1 lg:grid-cols-[1.12fr_1fr] items-center gap-12 lg:gap-14">
          {/* Left Copy */}
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#fffdf8] border border-[#d5cebf] text-xs font-extrabold tracking-[0.08em] uppercase text-[#1a1a1a]">
              <span className="w-2 h-2 rounded-full bg-[#357546]" />
              Fast Redis dispatch. Durable Postgres ledger.
            </span>

            <h1 className="font-display text-[2.75rem] sm:text-[3.5rem] lg:text-[4rem] font-extrabold leading-[1.04] tracking-[-0.04em] mt-6 mb-5 text-[#1a1a1a] relative inline-block">
              Stop dropping
              <br />
              background <span className="underline-orange">jobs.</span>
              <svg
                className="hidden sm:inline-block w-11 h-11 text-[#d7572c] ml-2 -mt-6 align-top"
                viewBox="0 0 50 50"
                aria-hidden="true"
              >
                <path
                  d="m24 4-3 17M44 17l-16 8M42 40l-14-9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </h1>

            <p className="text-[1.0625rem] text-[#5d5b54] leading-[1.75] max-w-[520px]">
              &ldquo;Just fire and forget&rdquo; isn&apos;t a backend plan.
              <br />
              Turn messy webhooks, emails, and scheduled tasks into clear, retried, auditable outcomes.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 mt-7 mb-5">
              <Link href="/dashboard" className="btn-primary">
                <span>Open Mission Control</span>
                <span>↗</span>
              </Link>
              <Link href="/blogs" className="btn-secondary">
                <span>Read Engineering Blogs</span>
                <span>→</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-[#57554d]">
              <span>✓ BullMQ + Redis 7</span>
              <span>✓ PostgreSQL audit table</span>
              <span>✓ Automatic retries &amp; DLQ</span>
            </div>

            <div className="flex items-center gap-2.5 text-xs text-[#676359] mt-8">
              <span className="text-[#ad6336] text-base">▤</span>
              <span>One small queue check. A lot fewer lost webhooks at 2 a.m.</span>
            </div>
          </div>

          {/* Right Visual: Clean Tilted Sample Job Card */}
          <div className="relative pt-8 pb-10 px-2 sm:px-4">
            <div className="font-display text-sm font-bold text-[#1a1a1a] mb-2 ml-4 -rotate-3 inline-flex items-center gap-1.5">
              <span>Every job leaves a clear trail</span>
              <span className="text-xl">↴</span>
            </div>

            <div className="relative z-10 bg-[#fffdf7] border-2 border-[#1a1a1a] rounded-[18px] p-5 sm:p-6 shadow-[7px_7px_0_#e5ddca] -rotate-1">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#e4dece]">
                <div className="flex items-center gap-2">
                  <span className="text-[#d75024] text-lg font-bold">⚡</span>
                  <strong className="text-sm font-extrabold text-[#1a1a1a]">
                    From enqueue to audit.
                  </strong>
                </div>

                {/* Clean interactive toggle */}
                <div className="inline-flex rounded-md border border-[#d5cfc1] bg-[#f8f5ed] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setDemoOutcome("completed")}
                    className={`px-2 py-0.5 rounded transition ${
                      demoOutcome === "completed"
                        ? "bg-[#fffdf7] text-[#1a1a1a] shadow-xs"
                        : "text-[#6a6357] hover:text-[#1a1a1a]"
                    }`}
                  >
                    Happy path
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoOutcome("dead_letter")}
                    className={`px-2 py-0.5 rounded transition ${
                      demoOutcome === "dead_letter"
                        ? "bg-[#fffdf7] text-[#973b34] shadow-xs"
                        : "text-[#6a6357] hover:text-[#1a1a1a]"
                    }`}
                  >
                    Failure → DLQ
                  </button>
                </div>
              </div>

              <div className="bg-[#f8f5ed] border border-[#d5cfc1] rounded-lg px-4 py-3.5 my-4">
                <span className="block text-[11px] font-extrabold tracking-[0.12em] uppercase text-[#737064]">
                  POST /api/jobs · send_webhook
                </span>
                <p className="font-mono text-xs text-[#1a1a1a] mt-1.5 leading-relaxed">
                  {`{ "url": "https://api.acme.dev/hooks/paid", "idempotency_key": "ord_9012" }`}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#526652] px-1 pb-4">
                <span>✓ SETNX Locked</span>
                <span className="flex-1 h-px bg-[#d6dccf]" />
                <span>✓ Redis Queued</span>
                <span className="flex-1 h-px bg-[#d6dccf]" />
                <span>{demoOutcome === "completed" ? "✓ Delivered" : "! Max Attempts"}</span>
              </div>

              {demoOutcome === "completed" ? (
                <div className="bg-[#edf5e9] border-[1.5px] border-[#75976e] rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-[#ddf1d9] text-[#245a2a] border border-[#75976e]">
                      ✓ COMPLETED
                    </span>
                    <span className="font-mono text-xs text-[#577351]">job_9bf3a1</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#1a1a1a] mt-3 mb-1">
                    Webhook delivered. Audit saved.
                  </h3>
                  <p className="text-sm text-[#52664d] leading-relaxed">
                    HTTP 200 OK received on attempt 1 of 3. Completion timestamp recorded in PostgreSQL.
                  </p>
                  <div className="flex items-center justify-between text-xs font-bold text-[#245a2a] border-t border-[#ccdac5] pt-2.5 mt-3">
                    <span>⚡ Live SSE update pushed to console</span>
                    <span>↗</span>
                  </div>
                </div>
              ) : (
                <div className="bg-[#ffe8e2] border-[1.5px] border-[#dca498] rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-[#ffe3df] text-[#973b34] border border-[#dca498]">
                      ! DEAD LETTER
                    </span>
                    <span className="font-mono text-xs text-[#852b21]">job_9bf3a1</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#1a1a1a] mt-3 mb-1">
                    Retried 3 times. Quarantined safely.
                  </h3>
                  <p className="text-sm text-[#852b21] leading-relaxed">
                    Target returned HTTP 502. Backed off exponentially (1s, 2s, 4s), then saved to DLQ for 1-click retry.
                  </p>
                  <div className="flex items-center justify-between text-xs font-bold text-[#973b34] border-t border-[#e8beb5] pt-2.5 mt-3">
                    <span>↻ Ready for manual replay in DLQ</span>
                    <span>↗</span>
                  </div>
                </div>
              )}

              <div className="text-center text-xs text-[#6a675d] mt-3.5 flex items-center justify-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#357546]" />
                <span>Illustrative example · try real jobs in the Dashboard</span>
              </div>
            </div>

            <div className="hidden sm:inline-block absolute -bottom-1 left-6 z-20 bg-[#fff6d6] border-[1.5px] border-[#1a1a1a] rounded-md px-3 py-1.5 text-xs font-bold -rotate-2">
              ⚡ Redis speed + PostgreSQL history
            </div>
          </div>
        </section>

        {/* ── 2. TRUST / CAPABILITY STRIP ─────────────────────────────────── */}
        <div className="bg-[#f7f1e5] border-y border-[#dcd6ca]">
          <div className="max-w-[1240px] mx-auto px-5 sm:px-10 py-5 flex flex-wrap items-center justify-between gap-4">
            <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-[#746d5f]">
              Built for dependable tasks
            </span>
            <div className="flex flex-wrap items-center gap-4 sm:gap-7 font-display font-semibold text-sm text-[#1a1a1a]">
              <span>Webhook delivery</span>
              <span className="text-[#bc9a6b]">✳</span>
              <span>Idempotent APIs</span>
              <span className="text-[#bc9a6b]">✳</span>
              <span>Cron schedules</span>
              <span className="text-[#bc9a6b]">✳</span>
              <span>Dead-letter recovery</span>
            </div>
          </div>
        </div>

        {/* ── 3. HOW IT WORKS (3 CLEAN STEPS) ─────────────────────────────── */}
        <section id="how-it-works" className="max-w-[1240px] mx-auto px-5 sm:px-10 py-20 lg:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#9c6f3c] mb-3">
                Less guesswork. Fewer silent failures.
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#1a1a1a]">
                One clean enqueue.
                <br />A much calmer backend.
              </h2>
            </div>
            <p className="text-sm text-[#625f58] max-w-sm leading-relaxed">
              Keep your API fast. Move slow emails, webhooks, and cron work into RelayX workers with full visibility.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="bg-[#fffdf7] border-[1.5px] border-[#d5cebe] rounded-2xl p-7">
              <div className="flex items-center justify-between mb-8 font-mono text-xs text-[#7d7464]">
                <span>01 /</span>
                <span className="w-12 h-12 rounded-xl bg-[#ffead9] border border-[#302e29] grid place-items-center text-xl -rotate-6 text-[#1a1a1a]">
                  ⌁
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-[#1a1a1a] mb-2">
                Send the job once.
              </h3>
              <p className="text-sm text-[#6a6357] leading-relaxed">
                Pass a job type, JSON payload, and optional idempotency key. Redis locks duplicates and PostgreSQL saves the record.
              </p>
            </article>

            <article className="bg-[#fffdf7] border-[1.5px] border-[#d5cebe] rounded-2xl p-7">
              <div className="flex items-center justify-between mb-8 font-mono text-xs text-[#7d7464]">
                <span>02 /</span>
                <span className="w-12 h-12 rounded-xl bg-[#f9eab2] border border-[#302e29] grid place-items-center text-xl rotate-6 text-[#1a1a1a]">
                  ⚡
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-[#1a1a1a] mb-2">
                Workers pick it up fast.
              </h3>
              <p className="text-sm text-[#6a6357] leading-relaxed">
                BullMQ workers receive tasks over Redis push sockets, enforce per-type rate limits, and abort hung requests on timeout.
              </p>
            </article>

            <article className="bg-[#fffdf7] border-[1.5px] border-[#d5cebe] rounded-2xl p-7">
              <div className="flex items-center justify-between mb-8 font-mono text-xs text-[#7d7464]">
                <span>03 /</span>
                <span className="w-12 h-12 rounded-xl bg-[#e4eddd] border border-[#302e29] grid place-items-center text-xl -rotate-3 text-[#1a1a1a]">
                  ↗
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-[#1a1a1a] mb-2">
                Inspect or replay anytime.
              </h3>
              <p className="text-sm text-[#6a6357] leading-relaxed">
                Watch live status changes in the console via Server-Sent Events, search history in SQL, or retry DLQ jobs in one click.
              </p>
            </article>
          </div>
        </section>

        {/* ── 4. THREE CLEAR OUTCOMES (SATIK VERDICT SECTION) ─────────────── */}
        <section className="bg-[#f5efdf] border-y border-[#e3d9c5] py-20 lg:py-24">
          <div className="max-w-[1240px] mx-auto px-5 sm:px-10">
            <div className="text-center max-w-xl mx-auto mb-10">
              <p className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#9c6f3c] mb-3">
                Clear states. Not silent guesswork.
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1a1a1a] mb-3">
                Your team shouldn&apos;t have to grep logs to find a failed job.
              </h2>
              <p className="text-sm text-[#6a6357]">
                Every task lands in a clear, searchable state.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <article className="bg-[#fffdf7] border-[1.5px] border-[#1a1a1a] rounded-2xl p-7 shadow-[3px_3px_0_#d7ceba] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-[#ddf1d9] text-[#245a2a] border border-[#75976e]">
                    ✓ COMPLETED
                  </span>
                  <h3 className="font-display text-xl font-bold text-[#1a1a1a] mt-6 mb-2">
                    Finished and recorded.
                  </h3>
                  <p className="text-sm text-[#625f58] leading-relaxed">
                    The handler succeeded within its timeout window. Start and completion times are stored in PostgreSQL.
                  </p>
                </div>
                <span className="text-sm font-bold text-[#1a1a1a] border-t border-[#ddd5c5] pt-4 mt-6 block">
                  Auditable history ↗
                </span>
              </article>

              <article className="bg-[#fffdf7] border-[1.5px] border-[#1a1a1a] rounded-2xl p-7 shadow-[3px_3px_0_#d7ceba] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-[#eee3fa] text-[#6b3697] border border-[#c4b5e0]">
                    ↻ RETRYING
                  </span>
                  <h3 className="font-display text-xl font-bold text-[#1a1a1a] mt-6 mb-2">
                    Temporary hiccup, waiting.
                  </h3>
                  <p className="text-sm text-[#625f58] leading-relaxed">
                    Downstream returned a 5xx or timed out. BullMQ schedules the next attempt using exponential backoff.
                  </p>
                </div>
                <span className="text-sm font-bold text-[#1a1a1a] border-t border-[#ddd5c5] pt-4 mt-6 block">
                  Exponential backoff ↗
                </span>
              </article>

              <article className="bg-[#fffdf7] border-[1.5px] border-[#1a1a1a] rounded-2xl p-7 shadow-[3px_3px_0_#d7ceba] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold px-2.5 py-1 rounded bg-[#ffe3df] text-[#973b34] border border-[#dca498]">
                    ! DEAD LETTER
                  </span>
                  <h3 className="font-display text-xl font-bold text-[#1a1a1a] mt-6 mb-2">
                    Quarantined for review.
                  </h3>
                  <p className="text-sm text-[#625f58] leading-relaxed">
                    All attempts failed. The payload and exact error message stay in the DLQ until you fix and retry or discard it.
                  </p>
                </div>
                <span className="text-sm font-bold text-[#1a1a1a] border-t border-[#ddd5c5] pt-4 mt-6 block">
                  One-click replay ↗
                </span>
              </article>
            </div>
          </div>
        </section>

        {/* ── 5. DEVELOPER API SECTION ────────────────────────────────────── */}
        <section id="api" className="max-w-[1240px] mx-auto px-5 sm:px-10 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-2 items-center gap-12 lg:gap-16">
          <div>
            <p className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#9c6f3c] mb-3">
              Built for backend engineers.
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-[#1a1a1a] mb-4">
              Your first queued job.
              <br />
              Two minutes from now.
            </h2>
            <p className="text-sm sm:text-base text-[#625f58] max-w-md leading-relaxed mb-6">
              One REST endpoint. Predictable JSON. Idempotency keys, priority levels, delayed runs, and cron schedules out of the box.
            </p>

            <Link href="/dashboard" className="btn-secondary">
              Try it in Dispatch Studio ↗
            </Link>

            <div className="flex flex-wrap items-center gap-6 text-sm font-extrabold text-[#1a1a1a] mt-8">
              <span>REST API</span>
              <span>Webhook Delivery</span>
              <span>Live SSE Stream</span>
            </div>
          </div>

          <div className="bg-[#222620] text-[#e6e5de] border-2 border-[#1a1a1a] rounded-2xl overflow-hidden shadow-[6px_6px_0_#e4d6ba] lg:rotate-1">
            <div className="bg-[#2b2f28] px-5 py-3.5 flex items-center justify-between text-xs font-mono text-[#9da394]">
              <span className="text-[#c6ad82] tracking-widest">● ● ●</span>
              <span>enqueue-webhook.sh</span>
              <span>cURL</span>
            </div>
            <pre className="p-6 text-xs sm:text-[13px] font-mono leading-[1.85] overflow-x-auto">
              <code>
                <span className="text-[#ffab79]">curl</span> -X POST http://localhost:5000/api/jobs \{"\n"}
                {"  "}-H &quot;Content-Type: application/json&quot; \{"\n"}
                {"  "}-d &apos;{"{\n"}
                {"    "}&quot;type&quot;: &quot;send_webhook&quot;,{"\n"}
                {"    "}&quot;priority&quot;: 10,{"\n"}
                {"    "}&quot;idempotency_key&quot;: &quot;inv_4092_paid&quot;,{"\n"}
                {"    "}&quot;payload&quot;: {"{ "}
                &quot;url&quot;: &quot;https://httpbin.org/post&quot;
                {" }\n"}
                {"  }"}&apos;
              </code>
            </pre>
            <div className="mx-6 py-4 border-t border-[#454a40] flex flex-wrap items-center gap-4 text-xs font-mono">
              <span className="text-[#b3de97] font-bold">201 Created</span>
              <code>&quot;status&quot;: &quot;pending&quot;</code>
              <span className="text-[#a8afa1] ml-auto">Idempotent-Replay supported</span>
            </div>
          </div>
        </section>

        {/* ── 6. DUAL-LAYER EXPLAINER BANNER ──────────────────────────────── */}
        <section className="max-w-[1160px] mx-auto px-5 sm:px-10 mb-8">
          <div className="bg-[#f3eddf] border border-[#d8cfbc] rounded-2xl p-8 sm:p-12 grid grid-cols-1 md:grid-cols-[0.9fr_1.3fr] items-center gap-10">
            <div
              className="h-52 rounded-xl border border-[#d9cfbb] grid place-items-center relative"
              style={{
                backgroundImage:
                  "linear-gradient(#d9cfbb 1px, transparent 1px), linear-gradient(90deg, #d9cfbb 1px, transparent 1px)",
                backgroundSize: "34px 34px",
              }}
            >
              <div className="bg-[#ffebdacc] border-2 border-dashed border-[#b66b45] rounded-xl px-5 py-4 -rotate-3 text-center">
                <span className="block font-display font-bold text-lg text-[#1a1a1a]">
                  Redis + Postgres
                </span>
                <span className="block font-mono text-xs text-[#7a4b2a] mt-1">
                  Speed + Audit Trail
                </span>
              </div>
              <span className="absolute -bottom-3 bg-[#fffbf2] border border-[#b9ad95] rounded px-3 py-1 font-mono text-xs font-bold tracking-wider">
                DUAL-LAYER ENGINE
              </span>
            </div>

            <div>
              <p className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#9c6f3c] mb-3">
                Why two stores instead of one?
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1a1a1a] mb-3">
                Memory for speed.
                <br />
                SQL for truth.
              </h2>
              <p className="text-sm sm:text-base text-[#625f58] leading-relaxed mb-5">
                Pure PostgreSQL queues struggle with row-lock polling and dead tuples at scale. Pure Redis queues drop old jobs from RAM. RelayX pairs both and documents the trade-offs in plain English.
              </p>
              <Link
                href="/blogs"
                className="text-sm font-extrabold text-[#1a1a1a] hover:text-[#b73c14] transition-colors"
              >
                Read the 3 engineering deep-dives →
              </Link>
            </div>
          </div>
        </section>

        {/* ── 7. FINAL CTA ────────────────────────────────────────────────── */}
        <section className="max-w-[1240px] mx-auto px-5 sm:px-10 py-16 lg:py-20 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#9c6f3c] mb-2">
              Ready to test it live?
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1a1a1a]">
              Clean queue control.
              <br />
              Built to inspect.
            </h2>
          </div>
          <Link href="/dashboard" className="btn-primary">
            <span>Launch Dashboard Console</span>
            <span>↗</span>
          </Link>
        </section>
      </main>

      {/* ── FOOTER ────────────────────────────────────────────────────────── */}
      <footer className="bg-[#f8f2e7] border-t border-[#d9d0bf]">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-10 py-12 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-10">
          <div>
            <RelayXLogo compact />
            <p className="text-sm text-[#665e52] mt-3 leading-relaxed">
              Reliable background job processing with BullMQ, Redis, and PostgreSQL.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-extrabold text-[#1a1a1a] mb-3">Platform</h3>
            <Link href="/dashboard" className="block text-[#665e52] hover:text-[#1a1a1a]">
              Mission Control
            </Link>
            <Link href="/#how-it-works" className="block text-[#665e52] hover:text-[#1a1a1a]">
              How it works
            </Link>
            <Link href="/#api" className="block text-[#665e52] hover:text-[#1a1a1a]">
              REST API
            </Link>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-extrabold text-[#1a1a1a] mb-3">Engineering</h3>
            <Link href="/blogs/how-the-old-flow-works" className="block text-[#665e52] hover:text-[#1a1a1a]">
              PostgreSQL SKIP LOCKED
            </Link>
            <Link href="/blogs/how-the-new-flow-works" className="block text-[#665e52] hover:text-[#1a1a1a]">
              BullMQ &amp; Redis Internals
            </Link>
            <Link href="/blogs/how-we-migrated-from-old-to-new-method" className="block text-[#665e52] hover:text-[#1a1a1a]">
              Dual-Layer Architecture
            </Link>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-extrabold text-[#1a1a1a] mb-3">Stack</h3>
            <span className="block text-[#665e52]">Node.js + Express + TypeScript</span>
            <span className="block text-[#665e52]">BullMQ + Redis 7</span>
            <span className="block text-[#665e52]">PostgreSQL 16 + Next.js</span>
          </div>
        </div>

        <div className="max-w-[1240px] mx-auto px-5 sm:px-10 py-5 border-t border-[#e1d8c8] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#756d60]">
          <span>© 2026 RelayX · Open Source</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#357546]" />
            Dual-Layer Engine · BullMQ + PostgreSQL
          </span>
        </div>
      </footer>
    </div>
  );
}
