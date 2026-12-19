import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar, { RelayXLogo } from "@/components/Navbar";
import { getBlogPost } from "@/lib/blogs";

export function generateStaticParams() {
  return [
    { slug: "how-the-old-flow-works" },
    { slug: "how-the-new-flow-works" },
    { slug: "how-we-migrated-from-old-to-new-method" },
    { slug: "old-postgresql-flow" },
    { slug: "new-bullmq-redis-flow" },
    { slug: "migrating-old-to-new-queue-engine" },
  ];
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const blog = getBlogPost(slug);

  if (!blog) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#fffbf2] text-[#1a1a1a]">
      <Navbar />

      <main className="flex-1 max-w-[820px] w-full mx-auto px-5 sm:px-8 pt-12 pb-20 space-y-8">
        <div>
          <Link
            href="/blogs"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#625f58] hover:text-[#1a1a1a] transition"
          >
            <span>←</span>
            <span>All engineering articles</span>
          </Link>
        </div>

        <header className="space-y-4 border-b border-[#dcd6ca] pb-7">
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#625f58]">
            <span className="px-2.5 py-0.5 rounded bg-[#ffead9] border border-[#ebc4a9] text-[#8d361a] font-sans font-extrabold">
              {blog.category}
            </span>
            <span>·</span>
            <span>{blog.date}</span>
            <span>·</span>
            <span>{blog.readTime}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold leading-tight text-[#1a1a1a]">
            {blog.title}
          </h1>

          <p className="text-base sm:text-lg text-[#5d5b54] leading-relaxed">
            {blog.subtitle}
          </p>

          <div className="flex items-center gap-3 pt-2">
            <div className="w-9 h-9 rounded-full bg-[#f4dfc4] border border-[#dac3a5] grid place-items-center font-display font-bold text-sm text-[#845d33]">
              S
            </div>
            <div className="text-xs">
              <div className="font-extrabold text-[#1a1a1a]">Shobhit Sharma</div>
              <div className="text-[#776f62]">RelayX Engineering Notes</div>
            </div>
          </div>
        </header>

        {/* Overview Callout */}
        <div className="p-5 sm:p-6 rounded-xl bg-[#fff3d5]/60 border border-[#e8d49e] text-[#1a1a1a] text-sm sm:text-base leading-[1.75]">
          {blog.content.overview}
        </div>

        {/* Clean Dark Schematic Box */}
        {blog.content.diagram && (
          <div className="bg-[#222620] text-[#e6e5de] border-2 border-[#1a1a1a] rounded-2xl overflow-hidden shadow-[5px_5px_0_#e4d6ba]">
            <div className="bg-[#2b2f28] px-4 py-2.5 flex items-center justify-between text-xs font-mono text-[#9da394]">
              <span className="text-[#c6ad82] tracking-widest">● ● ●</span>
              <span>Architecture Diagram</span>
            </div>
            <pre className="p-5 text-xs font-mono text-[#b3de97] overflow-x-auto leading-relaxed">
              <code>{blog.content.diagram.trim()}</code>
            </pre>
          </div>
        )}

        {/* Sections */}
        <div className="space-y-9 pt-2">
          {blog.content.sections.map((section) => (
            <section key={section.heading} className="space-y-3.5">
              <h2 className="font-display text-2xl font-bold text-[#1a1a1a]">
                {section.heading}
              </h2>

              <div className="space-y-3.5 text-sm sm:text-base text-[#3b3934] leading-[1.8]">
                {section.body.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              {section.codeSnippet && (
                <div className="bg-[#222620] text-[#e6e5de] border-2 border-[#1a1a1a] rounded-xl overflow-hidden my-4 shadow-[4px_4px_0_#e4d6ba]">
                  <div className="bg-[#2b2f28] px-4 py-2.5 flex items-center justify-between text-xs font-mono text-[#9da394]">
                    <span>{section.codeSnippet.caption || "Code example"}</span>
                    <span className="uppercase">{section.codeSnippet.language}</span>
                  </div>
                  <pre className="p-4 sm:p-5 text-xs sm:text-[13px] font-mono overflow-x-auto leading-[1.75] text-[#e6e5de]">
                    <code>{section.codeSnippet.code}</code>
                  </pre>
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Strengths & Trade-offs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
          <div className="p-6 rounded-2xl bg-[#edf5e9] border border-[#bbd1af] space-y-3">
            <h3 className="font-display text-base font-bold text-[#245a2a]">
              ✓ What works well
            </h3>
            <ul className="text-sm text-[#2f4b32] space-y-2 list-disc pl-5 leading-relaxed">
              {blog.content.pros.map((pro, idx) => (
                <li key={idx}>{pro}</li>
              ))}
            </ul>
          </div>

          <div className="p-6 rounded-2xl bg-[#fff4dc] border border-[#e8d49e] space-y-3">
            <h3 className="font-display text-base font-bold text-[#7a530b]">
              ! Trade-offs to keep in mind
            </h3>
            <ul className="text-sm text-[#5c4212] space-y-2 list-disc pl-5 leading-relaxed">
              {blog.content.cons.map((con, idx) => (
                <li key={idx}>{con}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Key Takeaway */}
        <div className="p-6 rounded-2xl bg-[#fffdf7] border-[1.5px] border-[#1a1a1a] shadow-[4px_4px_0_#e5ddca] space-y-2">
          <h3 className="font-display text-lg font-bold text-[#1a1a1a]">
            Key Takeaway
          </h3>
          <p className="text-sm sm:text-base text-[#4a4a4a] leading-relaxed">
            {blog.content.conclusion}
          </p>
        </div>

        {/* Bottom Navigation */}
        <div className="pt-6 border-t border-[#dcd6ca] flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/blogs"
            className="text-sm font-extrabold text-[#625f58] hover:text-[#1a1a1a]"
          >
            ← Back to all articles
          </Link>

          <Link href="/dashboard" className="btn-primary !min-h-[42px] !px-4">
            <span>Open Console</span>
            <span>↗</span>
          </Link>
        </div>
      </main>

      <footer className="bg-[#f8f2e7] border-t border-[#d9d0bf]">
        <div className="max-w-[820px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#756d60]">
          <RelayXLogo compact />
          <span>© 2026 RelayX Engineering Notes</span>
        </div>
      </footer>
    </div>
  );
}
