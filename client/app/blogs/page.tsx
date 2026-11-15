import React from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { BLOGS } from "@/lib/blogs";

export default function BlogsIndexPage() {
  return (
    <div className="relative min-h-screen bg-[#09090b] text-zinc-100 overflow-x-hidden font-sans selection:bg-zinc-800 selection:text-white">
      {/* ── Fixed Clean Navbar ──────────────────────────────────────────────── */}
      <Navbar />

      {/* ── Main Container (Clean Zinc Engineering Log) ────────────────────── */}
      <main className="relative z-10 max-w-4xl mx-auto pt-20 sm:pt-24 pb-16 px-4 sm:px-6 space-y-8">
        
        {/* Header Section */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-zinc-400 font-bold uppercase tracking-wider">
              ENGINEERING LOG
            </span>
            <span className="text-zinc-500">
              {BLOGS.length} entries · ed. 2026
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
            Architecture Write-ups &amp; Deep Dives
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 font-light max-w-2xl leading-relaxed">
            Technical notes on relational row-level locking, in-memory event loops, and our journey building RelayX&apos;s dual-layer engine.
          </p>
        </section>

        {/* ── Articles List ──────────────────────────────────────────────────── */}
        <section className="divide-y divide-zinc-800/80 border-t border-b border-zinc-800/80">
          {BLOGS.map((blog, idx) => {
            const num = `0${idx + 1}`;
            return (
              <article
                key={blog.slug}
                className="py-7 group space-y-2.5"
              >
                {/* Meta Row: 01 | Category Badge | Date | Read Time */}
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="text-zinc-500 font-bold">{num}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-zinc-900 text-zinc-300 border border-zinc-700/80">
                    {blog.category}
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-zinc-400 text-[11px]">{blog.date}</span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-zinc-400 text-[11px]">{blog.readTime}</span>
                </div>

                {/* Article Headline */}
                <h2 className="text-lg sm:text-xl font-bold text-zinc-100 tracking-tight group-hover:text-white transition-colors">
                  <Link href={`/blogs/${blog.slug}`}>
                    {blog.title}
                  </Link>
                </h2>

                {/* Excerpt */}
                <p className="text-xs sm:text-sm text-zinc-400 font-light leading-relaxed max-w-3xl">
                  {blog.summary}
                </p>

                {/* Author Signature & Read Link */}
                <div className="flex items-center justify-between pt-1.5 text-xs font-mono">
                  <span className="text-zinc-400 text-[11px]">
                    Shobhit Sharma
                  </span>
                  <Link
                    href={`/blogs/${blog.slug}`}
                    className="text-zinc-300 group-hover:text-white font-semibold flex items-center gap-1 transition"
                  >
                    <span>Read Article</span>
                    <span className="transition-transform group-hover:translate-x-1">→</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </section>

      </main>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer className="border-t border-zinc-800/80 py-8 px-4 text-center text-xs font-mono text-zinc-500">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>RelayX Technical Publications · Open Source</div>
          <Link href="/" className="hover:text-zinc-300 transition">
            ← Return to Home
          </Link>
        </div>
      </footer>
    </div>
  );
}
