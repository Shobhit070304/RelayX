"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function RelayXLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-display font-extrabold tracking-tight text-[#1a1a1a]">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className={compact ? "w-7 h-7" : "w-8 h-8"}
      >
        <rect
          x="3"
          y="3"
          width="34"
          height="34"
          rx="10"
          fill="#FF6B35"
          stroke="#1A1A1A"
          strokeWidth="2.5"
        />
        <path
          d="M12 20h10m0 0-4-4m4 4-4 4"
          stroke="#1A1A1A"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="28" cy="20" r="3" fill="#FFFBF2" stroke="#1A1A1A" strokeWidth="2.2" />
      </svg>
      <span className={compact ? "text-xl" : "text-2xl"} style={{ letterSpacing: "-0.04em" }}>
        relayx<span className="text-[#ff6b35]">.</span>
      </span>
    </span>
  );
}

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 w-full bg-[#fffbf2]/95 backdrop-blur-sm border-b border-[#dcd6ca]">
      <div className="max-w-[1240px] mx-auto px-5 sm:px-10 h-20 flex items-center justify-between gap-6">
        <Link href="/" aria-label="RelayX home" className="hover:opacity-90 transition">
          <RelayXLogo />
        </Link>

        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-8 text-sm font-bold text-[#1a1a1a]">
          <Link
            href="/#how-it-works"
            className="hover:text-[#b73c14] transition-colors"
          >
            How it works
          </Link>
          <Link
            href="/#api"
            className="hover:text-[#b73c14] transition-colors"
          >
            API
          </Link>
          <Link
            href="/blogs"
            className={`hover:text-[#b73c14] transition-colors ${
              pathname.startsWith("/blogs") ? "text-[#b73c14]" : ""
            }`}
          >
            Engineering Blogs
          </Link>
          <Link
            href="/dashboard"
            className={`hover:text-[#b73c14] transition-colors ${
              pathname === "/dashboard" ? "text-[#b73c14]" : ""
            }`}
          >
            Dashboard
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/blogs"
            className="md:hidden text-sm font-bold text-[#1a1a1a] px-2 py-1 hover:text-[#b73c14]"
          >
            Blogs
          </Link>
          <Link href="/dashboard" className="btn-primary !min-h-[40px] !px-4 !py-2 !text-xs sm:!text-sm">
            <span>Open Console</span>
            <span>↗</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
