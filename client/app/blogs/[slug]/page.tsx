import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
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

// Lightweight syntax highlighter for readable, colorful code snippets
function formatSyntaxHighlight(code: string): React.ReactNode {
  const lines = code.split("\n");

  return lines.map((line, lineIdx) => {
    // Comment line
    if (line.trim().startsWith("//") || line.trim().startsWith("--")) {
      return (
        <div key={lineIdx} className="text-zinc-500 italic">
          {line}
        </div>
      );
    }

    // Tokenize line with regex for keywords, strings, and identifiers
    const parts = line.split(/('(?:\\'|[^'])*'|"(?:\\"|[^"])*"|\b(?:SELECT|FROM|WHERE|AND|FOR UPDATE SKIP LOCKED|WITH|UPDATE|SET|RETURNING|ORDER BY|LIMIT|NOW|const|await|new|async|return|export|import|from|function)\b|\b\d+\b)/g);

    return (
      <div key={lineIdx} className="leading-relaxed">
        {parts.map((part, pIdx) => {
          if (!part) return null;

          // Strings in emerald
          if (part.startsWith("'") || part.startsWith('"')) {
            return (
              <span key={pIdx} className="text-emerald-400">
                {part}
              </span>
            );
          }

          // SQL & TS Keywords in purple
          if (
            /^(SELECT|FROM|WHERE|AND|FOR UPDATE SKIP LOCKED|WITH|UPDATE|SET|RETURNING|ORDER BY|LIMIT|NOW|const|await|new|async|return|export|import|from|function)$/.test(
              part
            )
          ) {
            return (
              <span key={pIdx} className="text-purple-400 font-semibold">
                {part}
              </span>
            );
          }

          // Numbers in amber
          if (/^\d+$/.test(part)) {
            return (
              <span key={pIdx} className="text-amber-400">
                {part}
              </span>
            );
          }

          // Function names in sky
          if (
            /^(Worker|add|executeWithTimeout|dbMarkJobProcessing|dbMarkJobCompleted|dbMarkJobFailed|handler)$/.test(
              part
            )
          ) {
            return (
              <span key={pIdx} className="text-sky-400">
                {part}
              </span>
            );
          }

          return <span key={pIdx} className="text-zinc-300">{part}</span>;
        })}
      </div>
    );
  });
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
    <div className="relative min-h-screen bg-[#09090b] text-zinc-100 overflow-x-hidden font-sans selection:bg-zinc-800 selection:text-white">
      {/* ── Fixed Clean Navbar ──────────────────────────────────────────────── */}
      <Navbar />

      {/* ── Main Article Layout (Less top padding: pt-20 sm:pt-24) ──────────── */}
      <main className="relative z-10 max-w-3xl mx-auto pt-20 sm:pt-24 pb-16 px-4 sm:px-6 space-y-7">
        
        {/* Back Link */}
        <div>
          <Link
            href="/blogs"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-zinc-100 transition"
          >
            <span>←</span>
            <span>Back to all articles</span>
          </Link>
        </div>

        {/* Metadata Pill Bar */}
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-zinc-900 text-zinc-300 border border-zinc-700">
            {blog.category}
          </span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-400 text-[11px]">{blog.date}</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-400 text-[11px]">{blog.readTime}</span>
        </div>

        {/* Article Headline */}
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-zinc-100 leading-tight">
          {blog.title}
        </h1>

        {/* Author Byline (Real data, NO role under name) */}
        <div className="flex items-center gap-3 pt-1 border-b border-zinc-800/80 pb-5">
          <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center font-bold text-xs text-zinc-200">
            S
          </div>
          <div className="text-xs">
            <div className="font-bold text-zinc-200">Shobhit Sharma</div>
            <div className="text-[11px] text-zinc-400 font-mono">
              Published on {blog.date} · {blog.readTime}
            </div>
          </div>
        </div>

        {/* Highlighted Lead Box */}
        <div className="p-4 sm:p-5 rounded-lg border-l-2 border-zinc-500 bg-zinc-900/60 border-r border-t border-b border-zinc-800/80">
          <p className="text-xs sm:text-sm text-zinc-300 font-light leading-relaxed">
            {blog.content.overview}
          </p>
        </div>

        {/* Architecture Flow Diagram */}
        {blog.content.diagram && (
          <div className="rounded-xl border border-zinc-800 bg-[#0d0e12] overflow-hidden shadow-xl">
            <div className="px-4 py-2 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between text-xs font-mono text-zinc-400">
              <span className="text-[11px] font-bold text-zinc-300">Architecture Flow Schematic</span>
              <span className="text-[10px] text-zinc-500 font-mono">ASCII SCHEMATIC</span>
            </div>
            <pre className="p-4 sm:p-5 text-[10px] sm:text-xs font-mono text-emerald-400 overflow-x-auto leading-relaxed">
              <code>{blog.content.diagram.trim()}</code>
            </pre>
          </div>
        )}

        {/* Deep Dive Content Sections */}
        <div className="space-y-8 pt-2">
          {blog.content.sections.map((section) => (
            <section key={section.heading} className="space-y-3">
              <h2 className="text-lg sm:text-xl font-bold text-zinc-100 tracking-tight">
                {section.heading}
              </h2>

              <div className="space-y-3 text-xs sm:text-sm text-zinc-300 font-light leading-relaxed">
                {section.body.map((p, pIdx) => (
                  <p key={pIdx}>{p}</p>
                ))}
              </div>

              {/* Colorful & Highly Readable Code Snippet Box */}
              {section.codeSnippet && (
                <div className="rounded-lg border border-zinc-800 bg-[#0c0d10] overflow-hidden my-3 shadow-md">
                  {section.codeSnippet.caption && (
                    <div className="px-3.5 py-1.5 border-b border-zinc-800/80 bg-zinc-950 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                      <span>{section.codeSnippet.caption}</span>
                      <span className="text-[10px] uppercase text-zinc-500">
                        {section.codeSnippet.language}
                      </span>
                    </div>
                  )}
                  <div className="p-4 text-xs font-mono overflow-x-auto">
                    {formatSyntaxHighlight(section.codeSnippet.code)}
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Pros & Cons Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
          <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-2">
            <h3 className="text-xs font-bold font-mono text-emerald-400 uppercase tracking-wider">
              ✔ Architectural Strengths
            </h3>
            <ul className="text-xs text-zinc-300 space-y-1.5 list-disc pl-4 font-light">
              {blog.content.pros.map((pro, pIdx) => (
                <li key={pIdx}>{pro}</li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-2">
            <h3 className="text-xs font-bold font-mono text-amber-400 uppercase tracking-wider">
              ⚠ Production Trade-offs
            </h3>
            <ul className="text-xs text-zinc-300 space-y-1.5 list-disc pl-4 font-light">
              {blog.content.cons.map((con, cIdx) => (
                <li key={cIdx}>{con}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Conclusion Box */}
        <div className="p-5 rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-2">
          <h3 className="text-xs font-bold font-mono text-zinc-200 uppercase tracking-wider">
            Key Architectural Takeaway
          </h3>
          <p className="text-xs sm:text-sm text-zinc-300 font-light leading-relaxed">
            {blog.content.conclusion}
          </p>
        </div>

        {/* Footer Navigation Back to Blogs */}
        <div className="pt-6 border-t border-zinc-800 flex items-center justify-between text-xs font-mono">
          <Link
            href="/blogs"
            className="text-zinc-400 hover:text-white transition flex items-center gap-1.5"
          >
            <span>←</span>
            <span>Back to all articles</span>
          </Link>

          <Link
            href="/dashboard"
            className="px-3.5 py-1.5 rounded-md bg-zinc-100 text-zinc-950 font-bold hover:bg-white transition"
          >
            Open Dashboard →
          </Link>
        </div>

      </main>
    </div>
  );
}
