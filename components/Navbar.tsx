"use client";
import Link from "next/link";
import { Eye, ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 transition-all duration-500"
      style={{
        background: scrolled ? "rgba(255, 250, 241, 0.86)" : "rgba(255, 250, 241, 0.55)",
        backdropFilter: "blur(18px) saturate(130%)",
        WebkitBackdropFilter: "blur(18px) saturate(130%)",
        borderBottom: `1px solid ${scrolled ? "rgba(18,35,45,0.18)" : "rgba(18,35,45,0.08)"}`,
      }}>
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">

        <Link href="/" className="flex items-center gap-2 font-bold text-sm"
          style={{ color: "var(--text)" }}>
          <div className="w-7 h-7 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(255,109,59,0.2)", border: "1px solid rgba(255,109,59,0.35)" }}>
            <Eye size={14} style={{ color: "var(--rose)" }} />
          </div>
          VisionNav AI
        </Link>

        <div className="flex items-center gap-6 text-xs font-medium"
          style={{ color: "var(--muted)" }}>
          <Link href="#features" className="hidden sm:block hover:opacity-100 transition-opacity">Features</Link>
          <Link href="#how"      className="hidden sm:block hover:opacity-100 transition-opacity">How It Works</Link>
          <Link href="#impact"   className="hidden sm:block hover:opacity-100 transition-opacity">Impact</Link>

          <Link href="/demo"
            className="btn-primary px-5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
            style={{ letterSpacing: "0.02em" }}>
            Try Demo <ArrowUpRight size={12} />
          </Link>
        </div>
      </div>
    </nav>
  );
}
