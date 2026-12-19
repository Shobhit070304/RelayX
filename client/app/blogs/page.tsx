import React from "react";
import Link from "next/link";
import Navbar, { RelayXLogo } from "@/components/Navbar";
import { BLOGS } from "@/lib/blogs";

export default function BlogsIndexPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#fffbf2] text-[#1a1a1a]">
      <Navbar />

      <main className="flex-1 max-w-[920px] w-full mx-auto px-5 sm:px-8 pt-14 pb-20 space-y-10">
        <section className="space-y-3 border-b border-[#dcd6ca] pb-8">
          <div className="flex items-center justify-between text-xs font-extrabold tracking-[0.12em] uppercase text-[#9c6f3c]">
            <span>Engineering Notes</span>
            <span className="font-mono text-[#776f62]">{BLOGS.length} articles</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#1a1a1a]">
            How RelayX works under the hood.
          </h1>
          <p className="text-base text-[#5d5b54] max-w-2xl leading-relaxed">
            Clear, plain-English write-ups on why SQL queues struggle at scale, how BullMQ uses Redis memory, and how our dual-layer design keeps both speed and history.
          </p>
        </section>

        <section className="space-y-6">
          {BLOGS.map((blog, idx) => (
            <article
              key={blog.slug}
              className="bg-[#fffdf7] border-[1.5px] border-[#d5cebe] hover:border-[#1a1a1a] rounded-2xl p-6 sm:p-8 transition shadow-[3px_3px_0_#e5ddca] space-y-3.5"
            >
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#625f58]">
                <span className="font-extrabold text-[#1a1a1a]">0{idx + 1}</span>
                <span className="px-2.5 py-0.5 rounded bg-[#ffead9] border border-[#ebc4a9] text-[#8d361a] font-sans font-extrabold">
                  {blog.category}
                </span>
                <span>·</span>
                <span>{blog.date}</span>
                <span>·</span>
                <span>{blog.readTime}</span>
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1a1a1a]">
                <Link href={`/blogs/${blog.slug}`} className="hover:text-[#b73c14] transition-colors">
                  {blog.title}
                </Link>
              </h2>

              <p className="text-sm sm:text-base text-[#5d5b54] leading-relaxed">
                {blog.summary}
              </p>

              <div className="pt-2 flex items-center justify-between text-xs font-bold">
                <span className="text-[#776f62]">By Shobhit Sharma</span>
                <Link
                  href={`/blogs/${blog.slug}`}
                  className="text-[#1a1a1a] hover:text-[#b73c14] font-extrabold transition"
                >
                  Read article →
                </Link>
              </div>
            </article>
          ))}
        </section>
      </main>

      <footer className="bg-[#f8f2e7] border-t border-[#d9d0bf]">
        <div className="max-w-[920px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#756d60]">
          <RelayXLogo compact />
          <Link href="/" className="font-bold text-[#1a1a1a] hover:text-[#b73c14]">
            ← Back to Home
          </Link>
        </div>
      </footer>
    </div>
  );
}
