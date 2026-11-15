"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 w-full transition-all duration-200 px-4 sm:px-8 py-3.5 ${
        isScrolled
          ? "bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/80 shadow-lg shadow-black/40"
          : "bg-transparent border-b border-zinc-800/40"
      }`}
    >
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        {/* Left: Brand Monogram + Title */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="relative flex items-center justify-center w-7 h-7 rounded-lg transition-transform group-hover:scale-105">
            <Image
              src="/logo.svg"
              alt="RelayX Logo"
              width={26}
              height={26}
              className="h-6.5 w-6.5 object-contain"
            />
          </div>
          <span className="text-base font-bold tracking-tight text-zinc-100 group-hover:text-white transition">
            RelayX
          </span>
        </Link>

        {/* Right: Only Dashboard & Blogs */}
        <div className="flex items-center gap-2 sm:gap-4 text-xs font-mono">
          <Link
            href="/dashboard"
            className={`px-3 py-1.5 rounded-md transition-all ${
              pathname === "/dashboard"
                ? "bg-zinc-800 text-zinc-100 font-semibold border border-zinc-700"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent"
            }`}
          >
            Dashboard
          </Link>
          <Link
            href="/blogs"
            className={`px-3 py-1.5 rounded-md transition-all ${
              pathname.startsWith("/blogs")
                ? "bg-zinc-800 text-zinc-100 font-semibold border border-zinc-700"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent"
            }`}
          >
            Blogs
          </Link>
        </div>
      </div>
    </header>
  );
}
