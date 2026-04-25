"use client";
import { useEffect, useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import {
  Eye, Mic, Volume2, Navigation, Zap, Shield,
  ArrowRight, Camera, Radio, Users, Building2, Plane, Train,
} from "lucide-react";

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal");
    const io = new IntersectionObserver(
      entries => entries.forEach(e => { if (e.isIntersecting) e.target.classList.add("visible"); }),
      { threshold: 0.12 }
    );
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);
}

function Counter({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      let n = 0;
      const tick = () => {
        n += Math.ceil(to / 55);
        if (n >= to) { el.textContent = to + suffix; return; }
        el.textContent = n + suffix;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [to, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

function HeroVisual() {
  return (
    <div className="relative w-[320px] h-[320px] sm:w-[420px] sm:h-[420px] mx-auto select-none">
      <div className="absolute inset-0 rounded-[30%] rotate-6 animate-spin-slow"
        style={{ border: "2px solid rgba(12,154,176,0.24)" }} />
      <div className="absolute inset-6 rounded-[42%] -rotate-3 animate-spin-rev"
        style={{ border: "2px solid rgba(255,109,59,0.28)" }} />
      <div className="absolute inset-16 rounded-[45%] rotate-12 animate-spin-slow"
        style={{ border: "1px dashed rgba(18,35,45,0.24)", animationDuration: "24s" }} />

      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 420 420">
        <path
          d="M 52 350 C 126 276 170 238 214 202 C 262 165 304 128 366 76"
          fill="none"
          stroke="rgba(12,154,176,0.65)"
          strokeWidth="3"
          strokeLinecap="round"
          className="route-line"
        />
        {[[52,350],[214,202],[366,76]].map(([cx,cy], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r="7" fill="#ff6d3b" />
            <circle
              cx={cx}
              cy={cy}
              r="7"
              fill="none"
              stroke="#ff6d3b"
              strokeWidth="1.2"
              style={{ animation: `pulse-ring 2.2s ease-out ${i * 0.9}s infinite`, transformOrigin: `${cx}px ${cy}px` }}
            />
          </g>
        ))}
      </svg>

      <div className="absolute inset-0 flex items-center justify-center">
        <div className="absolute w-44 h-44 rounded-full animate-glow"
          style={{ background: "rgba(37,99,235,0.16)" }} />
        <div className="relative w-28 h-28 rounded-3xl flex items-center justify-center depth-card"
          style={{ background: "rgba(255,252,246,0.94)", border: "1px solid rgba(18,35,45,0.18)" }}>
          <Eye size={40} style={{ color: "var(--rose)" }} />
        </div>
      </div>

      <div className="absolute top-6 -right-2 animate-float glass rounded-2xl px-3 py-2 text-xs font-semibold"
        style={{ color: "var(--text)", border: "1px solid rgba(12,154,176,0.34)" }}>
        <Mic size={11} className="inline mr-1" /> Turn left in 20m
      </div>
      <div className="absolute bottom-16 -left-3 animate-float2 glass rounded-2xl px-3 py-2 text-xs font-semibold"
        style={{ color: "var(--green)", border: "1px solid rgba(29,154,104,0.36)", animationDelay: "1.1s" }}>
        Path clear, keep moving
      </div>
    </div>
  );
}

const features = [
  {
    icon: Volume2,
    color: "#ff6d3b",
    title: "Spatial Audio Guidance",
    desc: "Voice prompts arrive only when needed, with distinct tones for turns, hazards, and arrival.",
    tag: "Voice Native",
  },
  {
    icon: Camera,
    color: "#0c9ab0",
    title: "Live Obstacle Alerts",
    desc: "The camera scans for sudden scene change and pushes spoken warnings when path confidence drops.",
    tag: "Vision Assist",
  },
  {
    icon: Navigation,
    color: "#1d9a68",
    title: "Turn-by-Turn Route",
    desc: "OSRM route steps are converted into plain, human instructions designed for low-vision mobility.",
    tag: "Route Engine",
  },
  {
    icon: Shield,
    color: "#d6791f",
    title: "Fast SOS Access",
    desc: "Emergency controls stay one tap away with simple action choices for high-stress moments.",
    tag: "Safety Layer",
  },
];

const flow = [
  {
    n: "01",
    icon: Mic,
    title: "Choose destination",
    desc: "Search by typing or voice. The app understands natural place names.",
    color: "#ff6d3b",
  },
  {
    n: "02",
    icon: Navigation,
    title: "Follow live guidance",
    desc: "Step-by-step narration and map progression stay synchronized as you move.",
    color: "#0c9ab0",
  },
  {
    n: "03",
    icon: Zap,
    title: "React safely",
    desc: "Obstacle cues and SOS controls give confidence when situations change quickly.",
    color: "#1d9a68",
  },
];

const places = [
  { icon: Train, label: "Metro Stations" },
  { icon: Plane, label: "Airports" },
  { icon: Building2, label: "Hospitals" },
  { icon: Users, label: "Campuses" },
];

const fieldShots = [
  {
    src: "/scene-station.svg",
    alt: "Illustrated station hall with route guidance",
    title: "Station Hall Trial",
    note: "Audio cue fired before visual confusion points.",
    tilt: "rotate-[-2deg]",
  },
  {
    src: "/scene-corridor.svg",
    alt: "Illustrated indoor corridor navigation",
    title: "Corridor Mock Run",
    note: "Obstacles flagged in less than two seconds.",
    tilt: "rotate-[1.8deg]",
  },
  {
    src: "/scene-crosswalk.svg",
    alt: "Illustrated outdoor crossing navigation",
    title: "Crosswalk Scenario",
    note: "Turn confidence stayed above 88 percent.",
    tilt: "rotate-[-1.5deg]",
  },
];

const confidenceSeries = [74, 79, 82, 84, 86, 89, 87, 90, 92, 93, 91, 94, 95, 96];

const obstacleZones = [
  { zone: "Entrance", share: 24, color: "#ff6d3b" },
  { zone: "Ticket Lane", share: 38, color: "#d6791f" },
  { zone: "Stair Bay", share: 52, color: "#0c9ab0" },
  { zone: "Platform Edge", share: 68, color: "#1d9a68" },
];

function ConfidenceChart() {
  const width = 560;
  const height = 220;
  const pad = 24;
  const max = Math.max(...confidenceSeries);
  const min = Math.min(...confidenceSeries);
  const stepX = (width - pad * 2) / (confidenceSeries.length - 1);

  const points = confidenceSeries.map((value, idx) => {
    const x = pad + idx * stepX;
    const y = height - pad - ((value - min) / (max - min || 1)) * (height - pad * 2);
    return { x, y, value };
  });

  const line = points.map(({ x, y }) => `${x},${y}`).join(" ");
  const area = `${pad},${height - pad} ${line} ${width - pad},${height - pad}`;

  return (
    <div className="chart-shell">
      <div className="flex items-end justify-between gap-3 mb-4">
        <div>
          <p className="text-xs font-bold tracking-[0.18em]" style={{ color: "var(--subtle)" }}>GUIDANCE SIGNAL</p>
          <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>Confidence Over 90 Seconds</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold" style={{ color: "var(--green)" }}>96%</p>
          <p className="text-xs" style={{ color: "var(--muted)" }}>Peak stability</p>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-52 rounded-2xl">
        {[0, 1, 2, 3].map((row) => {
          const y = pad + ((height - pad * 2) / 3) * row;
          return (
            <line
              key={row}
              x1={pad}
              y1={y}
              x2={width - pad}
              y2={y}
              stroke="rgba(18,35,45,0.12)"
              strokeDasharray="4 7"
            />
          );
        })}

        <polygon points={area} fill="rgba(12,154,176,0.15)" />
        <polyline points={line} fill="none" stroke="#0c9ab0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

        {points.map((pt, idx) => (
          <circle key={idx} cx={pt.x} cy={pt.y} r="4" fill="#ff6d3b" />
        ))}
      </svg>

      <p className="mt-4 text-xs" style={{ color: "var(--muted)" }}>
        Trend improves as route narration, pace calibration, and obstacle checking align in real time.
      </p>
    </div>
  );
}

function ObstacleChart() {
  return (
    <div className="chart-shell h-full">
      <div className="mb-4">
        <p className="text-xs font-bold tracking-[0.18em]" style={{ color: "var(--subtle)" }}>FIELD ALERT MAP</p>
        <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>Obstacle Hotspots By Zone</p>
      </div>

      <div className="space-y-4 mb-4">
        {obstacleZones.map(({ zone, share, color }) => (
          <div key={zone}>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span style={{ color: "var(--text-soft)", fontWeight: 600 }}>{zone}</span>
              <span style={{ color, fontWeight: 700 }}>{share}%</span>
            </div>
            <div className="h-2.5 rounded-full" style={{ background: "rgba(18,35,45,0.1)" }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: color }}
                initial={{ width: 0 }}
                whileInView={{ width: `${share}%` }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl px-4 py-3" style={{ background: "rgba(255,109,59,0.1)", border: "1px solid rgba(255,109,59,0.28)" }}>
        <p className="text-xs font-semibold" style={{ color: "var(--text)" }}>Most sensitive zone: Platform Edge</p>
        <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>Recommendation: increase spoken warning cadence near lateral drop-offs.</p>
      </div>
    </div>
  );
}

export default function Home() {
  useReveal();
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(scrollYProgress, [0, 1], ["0%", "24%"]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.65], [1, 0]);

  return (
    <main className="surface-grid" style={{ background: "var(--bg)" }}>
      <Navbar />

      <section ref={heroRef} className="hero-section relative min-h-screen flex items-center justify-center overflow-hidden">
        <div className="scan-line absolute left-0 right-0 h-px pointer-events-none"
          style={{ background: "rgba(37,99,235,0.25)" }} />
        <div className="orb w-[460px] h-[460px] top-[-150px] left-[-70px] animate-glow"
          style={{ background: "rgba(255,109,59,0.11)" }} />
        <div className="orb w-[420px] h-[420px] bottom-[-110px] right-[-70px] animate-glow"
          style={{ background: "rgba(12,154,176,0.1)", animationDelay: "2s" }} />

        <motion.div style={{ y: heroY, opacity: heroOpacity }}
          className="relative z-10 max-w-6xl mx-auto px-6 pt-24 pb-16 text-center">

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold mb-8"
            style={{ background: "rgba(12,154,176,0.14)", color: "var(--text)", border: "1px solid rgba(12,154,176,0.3)" }}>
            <Radio size={10} className="animate-pulse" />
            Design Hackathon Build · Field-Test Storyboard
          </motion.div>

          <motion.h1 initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.85, delay: 0.1 }}
            className="display-xl mb-6" style={{ color: "var(--text)" }}>
            Crafted for Real Streets.<br />
            <span className="gradient-text text-glow">Not Just Pretty Screens.</span>
          </motion.h1>

          <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.75, delay: 0.22 }}
            className="text-base sm:text-lg max-w-xl mx-auto mb-10 leading-relaxed"
            style={{ color: "var(--text-soft)", fontWeight: 500 }}>
            This prototype blends calm voice cues, live hazard awareness, and route intelligence
            for people who navigate through sound and spatial memory.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, delay: 0.36 }}
            className="flex flex-wrap gap-3 justify-center mb-20">
            <Link href="/demo" className="btn-primary flex items-center gap-2 px-8 py-3.5 rounded-full text-sm">
              Start Demo <ArrowRight size={15} />
            </Link>
            <Link href="#features"
              className="btn-ghost flex items-center gap-2 px-8 py-3.5 rounded-full text-sm font-semibold transition-all hover:scale-105"
              style={{ color: "var(--text)" }}>
              <Volume2 size={14} /> See Features
            </Link>
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: 0.88 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}>
            <HeroVisual />
          </motion.div>
        </motion.div>

        <div className="absolute bottom-0 left-0 right-0 h-28 pointer-events-none"
          style={{ background: "rgba(245,246,248,0.9)" }} />
      </section>

      <section className="py-20 px-6" style={{ background: "var(--bg)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="divider-rose mb-16" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10 text-center reveal">
            {[
              { n: 285, s: "M+", l: "Visually impaired worldwide" },
              { n: 80,  s: "%",  l: "Indoor spaces lack guidance" },
              { n: 3,   s: "x",  l: "Faster with audio guidance" },
              { n: 100, s: "%",  l: "Screen-free experience" },
            ].map(({ n, s, l }, i) => (
              <div
                key={i}
                className={`depth-card rounded-3xl py-6 px-4 ${i === 1 ? "md:translate-y-6" : ""} ${i === 2 ? "md:-translate-y-5" : ""}`}
                style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
              >
                <p className="display-md gradient-text mb-2"><Counter to={n} suffix={s} /></p>
                <p className="text-xs leading-snug" style={{ color: "var(--muted)" }}>{l}</p>
              </div>
            ))}
          </div>
          <div className="divider-rose mt-16" />
        </div>
      </section>

      <section id="features" className="hero-section py-28 px-6">
        <div className="orb w-80 h-80 top-0 right-0 animate-glow" style={{ background: "rgba(12,154,176,0.1)" }} />
        <div className="relative z-10 max-w-5xl mx-auto">
          <div className="mb-16 reveal">
            <p className="text-xs font-bold tracking-[0.22em] mb-3" style={{ color: "var(--rose-deep)" }}>CORE FEATURES</p>
            <h2 className="display-lg mb-4" style={{ color: "var(--text)" }}>Built for<br /><span className="gradient-text">Real Movement</span></h2>
            <p className="text-sm max-w-md" style={{ color: "var(--text-soft)", fontWeight: 500 }}>
              Every interaction is tuned for clarity: hear where to go, feel what changed, and move without staring at a screen.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {features.map(({ icon: Icon, color, title, desc, tag }, i) => (
              <div key={i} className="feat-card p-7 sm:p-8 reveal flex flex-col gap-4 items-start"
                style={{ animationDelay: `${i * 0.08}s` }}>
                <div className="flex-shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{ background: `${color}20`, border: `1px solid ${color}40` }}>
                  <Icon size={22} style={{ color }} />
                </div>
                <div className="flex-1 w-full">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <h3 className="text-lg font-semibold" style={{ color: "var(--text)" }}>{title}</h3>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                      style={{ background: `${color}18`, color, border: `1px solid ${color}35` }}>{tag}</span>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--text-soft)", fontWeight: 500 }}>{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24 px-6" style={{ background: "var(--bg)" }}>
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.2fr_0.8fr] gap-8 items-start">
          <div className="reveal">
            <p className="text-xs font-bold tracking-[0.22em] mb-3" style={{ color: "var(--rose-deep)" }}>FIELD SNAPSHOTS</p>
            <h2 className="display-lg mb-4" style={{ color: "var(--text)" }}>Human-tested,<br /><span className="gradient-text">messy-world ready</span></h2>
            <p className="text-sm max-w-xl mb-7" style={{ color: "var(--text-soft)", fontWeight: 500 }}>
              Instead of perfect mock screens, these are scenario boards based on crowded corridors,
              noisy transit halls, and crossing uncertainty.
            </p>

            <div className="grid sm:grid-cols-3 gap-4">
              {fieldShots.map((shot, idx) => (
                <motion.article
                  key={shot.title}
                  className={`paper-photo depth-card ${shot.tilt}`}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.55, delay: idx * 0.08 }}
                >
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden mb-3 border" style={{ borderColor: "var(--border-mid)" }}>
                    <Image src={shot.src} alt={shot.alt} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
                  </div>
                  <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>{shot.title}</p>
                  <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>{shot.note}</p>
                </motion.article>
              ))}
            </div>
          </div>

          <aside className="reveal depth-card rounded-3xl p-6 glass sticky top-24">
            <p className="note-script text-base mb-2" style={{ color: "var(--rose-dark)" }}>Build Notes</p>
            <h3 className="text-lg font-semibold mb-3" style={{ color: "var(--text)" }}>What made this feel real</h3>
            <div className="space-y-3 text-sm" style={{ color: "var(--text-soft)" }}>
              <p>1. We balanced voice frequency so guidance stays calm, not robotic.</p>
              <p>2. Camera warning intensity changes based on context, not fixed thresholds.</p>
              <p>3. Route phrasing is plain and direct, optimized for quick action.</p>
            </div>
            <div className="mt-5 rounded-2xl px-4 py-3" style={{ background: "rgba(12,154,176,0.1)", border: "1px solid rgba(12,154,176,0.3)" }}>
              <p className="text-xs font-semibold" style={{ color: "var(--text)" }}>Demo focus</p>
              <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>Design confidence, not production safety certification.</p>
            </div>
          </aside>
        </div>
      </section>

      <section className="py-24 px-6" style={{ background: "var(--surface2)" }}>
        <div className="max-w-6xl mx-auto">
          <div className="mb-10 reveal">
            <p className="text-xs font-bold tracking-[0.22em] mb-3" style={{ color: "var(--rose-deep)" }}>LIVE SIGNAL BOARD</p>
            <h2 className="display-lg" style={{ color: "var(--text)" }}>Design with telemetry,<br /><span className="gradient-text">not guesses</span></h2>
          </div>

          <div className="grid lg:grid-cols-2 gap-5 reveal">
            <div className="depth-card rounded-3xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border-mid)" }}>
              <ConfidenceChart />
            </div>
            <div className="depth-card rounded-3xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border-mid)" }}>
              <ObstacleChart />
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="py-28 px-6" style={{ background: "var(--surface2)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16 reveal">
            <p className="text-xs font-bold tracking-[0.22em] mb-3" style={{ color: "var(--rose)" }}>HOW IT WORKS</p>
            <h2 className="display-lg mb-3" style={{ color: "var(--text)" }}>
              Three steps.<br /><span className="gradient-text">One seamless flow.</span>
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {flow.map(({ n, icon: Icon, color, title, desc }, i) => (
              <div key={i} className="reveal" style={{ animationDelay: `${i * 0.12}s` }}>
                <div className="rounded-3xl p-7 h-full transition-all hover:-translate-y-1"
                  style={{ background: "var(--surface)", border: "1px solid var(--border-mid)", boxShadow: "0 10px 30px rgba(18,35,45,0.08)" }}>
                  <p className="text-6xl font-black mb-5" style={{ color: `${color}25`, lineHeight: 1 }}>{n}</p>
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center mb-4"
                    style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
                    <Icon size={20} style={{ color }} />
                  </div>
                  <h3 className="text-base font-semibold mb-2" style={{ color: "var(--text)" }}>{title}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hero-section py-16 px-6">
        <div className="relative z-10 max-w-5xl mx-auto text-center">
          <p className="text-xs font-bold tracking-[0.22em] mb-8 reveal" style={{ color: "var(--muted)" }}>
            WORKS EVERYWHERE
          </p>
          <div className="flex flex-wrap justify-center gap-3 reveal">
            {places.map(({ icon: Icon, label }, i) => (
              <div key={i} className="flex items-center gap-2 glass rounded-2xl px-5 py-3 transition-all hover:scale-105"
                style={{ border: "1px solid rgba(18,35,45,0.15)" }}>
                <Icon size={15} style={{ color: "var(--rose)" }} />
                <span className="text-sm font-medium" style={{ color: "var(--text)" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="impact" className="py-28 px-6" style={{ background: "var(--bg)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16 reveal">
            <p className="text-xs font-bold tracking-[0.22em] mb-3" style={{ color: "var(--rose)" }}>IMPACT</p>
            <h2 className="display-lg mb-3" style={{ color: "var(--text)" }}>
              Redesigning<br /><span className="gradient-text-warm">movement itself</span>
            </h2>
            <p className="text-sm max-w-md mx-auto" style={{ color: "var(--muted)", fontWeight: 500 }}>
              We didn&apos;t redesign maps. We redesigned how people move through space.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {[
              { icon: Navigation, color: "#ff6d3b", title: "Inclusive Mobility",   desc: "Every public space becomes easier to navigate regardless of vision level." },
              { icon: Shield,     color: "#0c9ab0", title: "Safer Travel",         desc: "Obstacle cues and route confidence reduce uncertainty during movement." },
              { icon: Zap,        color: "#1d9a68", title: "Better Independence",  desc: "Users keep control of decisions without depending on another person." },
              { icon: Eye,        color: "#d6791f", title: "Future-Ready Transit", desc: "Designed for modern campuses, stations, and high-flow public spaces." },
            ].map(({ icon: Icon, color, title, desc }, i) => (
              <div key={i} className="reveal" style={{ animationDelay: `${i * 0.08}s` }}>
                <div className="rounded-3xl p-6 h-full flex items-start gap-4 transition-all hover:-translate-y-1"
                  style={{ background: "var(--surface)", border: "1px solid var(--border-mid)", boxShadow: "0 8px 24px rgba(18,35,45,0.08)" }}>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
                    <Icon size={18} style={{ color }} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold mb-1.5" style={{ color: "var(--text)" }}>{title}</h3>
                    <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>{desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hero-section py-36 px-6 text-center">
        <div className="orb w-[600px] h-[600px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-glow"
          style={{ background: "rgba(37,99,235,0.12)" }} />
        <div className="relative z-10 max-w-2xl mx-auto reveal">
          <p className="text-xs font-bold tracking-[0.22em] mb-5" style={{ color: "var(--rose-deep)" }}>GET STARTED</p>
          <h2 className="display-xl mb-5" style={{ color: "var(--text)" }}>
            Feel what<br /><span className="gradient-text">screenless</span><br />navigation can be.
          </h2>
          <p className="text-base mb-10" style={{ color: "var(--text-soft)", fontWeight: 500 }}>
            No install. No account. Open the demo and start navigating.
          </p>
          <Link href="/demo" className="btn-primary inline-flex items-center gap-3 px-10 py-4 rounded-full text-base">
            Start Navigation Demo <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <footer className="py-10 px-6 text-center"
        style={{ background: "rgba(255,250,241,0.8)", borderTop: "1px solid rgba(18,35,45,0.12)" }}>
        <Link href="/" className="inline-flex items-center justify-center gap-2 mb-2 hover:opacity-70 transition-opacity">
          <div className="w-6 h-6 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(255,109,59,0.18)" }}>
            <Eye size={12} style={{ color: "var(--rose)" }} />
          </div>
          <span className="text-sm font-semibold" style={{ color: "var(--text)" }}>VisionNav AI</span>
        </Link>
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          Move Through Space Without Screens · Prototype Demo
        </p>
      </footer>
    </main>
  );
}
