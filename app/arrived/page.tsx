"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle, RotateCcw, Phone, Bookmark, Eye, Mic } from "lucide-react";

interface SpeechRecognitionResultShape {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultShape) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";
  utterance.rate = 0.95;
  utterance.volume = 1;
  window.speechSynthesis.speak(utterance);
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

function ArrivedContent() {
  const params = useSearchParams();
  const router = useRouter();
  const destLabel = params.get("toLabel") || params.get("dest") || "Destination";
  const [listening, setListening] = useState(false);
  const [voiceLoopOn, setVoiceLoopOn] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const loopRef = useRef(false);

  const speakArrivalSummary = useCallback(() => {
    speak(`You have arrived at ${destLabel}. Say navigate again, call assistance, or save route.`);
  }, [destLabel]);

  const runVoiceCommand = useCallback((spoken: string) => {
    const text = spoken.toLowerCase();
    if (text.includes("navigate again") || text.includes("restart") || text.includes("go again")) {
      speak("Opening route setup.");
      setTimeout(() => router.push("/demo"), 450);
      return;
    }
    if (text.includes("call assistance") || text.includes("open sos") || text === "sos") {
      speak("Opening emergency help.");
      setTimeout(() => router.push("/sos"), 450);
      return;
    }
    if (text.includes("save route") || text.includes("bookmark")) {
      speak("Save route noted. This action is currently a prototype.");
      return;
    }
    if (text.includes("repeat") || text.includes("status")) {
      speakArrivalSummary();
      return;
    }
    speak("Command not recognized. Say navigate again, call assistance, or save route.");
  }, [router, speakArrivalSummary]);

  const stopVoiceCommand = useCallback((announce = true) => {
    loopRef.current = false;
    recRef.current?.stop();
    recRef.current = null;
    setListening(false);
    setVoiceLoopOn(false);
    if (announce) speak("Arrival voice commands stopped.");
  }, []);

  const startVoiceCommand = useCallback(() => {
    const SR = getSpeechRecognitionCtor();
    if (!SR) {
      speak("Voice input is not supported in this browser.");
      return;
    }
    if (loopRef.current) return;
    loopRef.current = true;
    setVoiceLoopOn(true);
    speak("Arrival voice commands enabled.");

    const listenOnce = () => {
      if (!loopRef.current) return;
      const rec = new SR();
      recRef.current = rec;
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => setListening(true);
      rec.onerror = () => setListening(false);
      rec.onresult = (event) => runVoiceCommand(event.results[0][0].transcript);
      rec.onend = () => {
        setListening(false);
        if (!loopRef.current) return;
        const retry = () => {
          if (!loopRef.current) return;
          if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
            window.setTimeout(retry, 420);
            return;
          }
          listenOnce();
        };
        window.setTimeout(retry, 260);
      };
      rec.start();
    };

    listenOnce();
  }, [runVoiceCommand]);

  useEffect(() => {
    speakArrivalSummary();
    const t = window.setTimeout(() => startVoiceCommand(), 700);
    return () => window.clearTimeout(t);
  }, [speakArrivalSummary, startVoiceCommand]);

  useEffect(() => {
    return () => {
      loopRef.current = false;
      recRef.current?.stop();
    };
  }, []);

  return (
    <main className="surface-grid relative min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12"
      style={{ background: "var(--bg)" }}>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-80 h-80 rounded-full opacity-20 blur-3xl"
          style={{ background: "rgba(29,154,104,0.35)" }} />
      </div>

      <div className="depth-card depth-card-dark relative z-10 max-w-md w-full text-center rounded-3xl p-6 sm:p-8"
        style={{ background: "var(--surface)", border: "1px solid var(--border-mid)", boxShadow: "0 18px 44px rgba(18,35,45,0.1)" }}>

        <div className="relative flex items-center justify-center mb-8">
          {[1,2,3].map(i => (
            <motion.div key={i} className="absolute rounded-full border"
              style={{ borderColor: "rgba(232,145,154,0.25)", width: 60+i*40, height: 60+i*40 }}
              initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i*0.15, duration: 0.6, ease: "easeOut" }} />
          ))}
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 12 }}
            className="w-20 h-20 rounded-full flex items-center justify-center"
            style={{ background: "var(--green)" }}>
            <CheckCircle size={40} className="text-white" />
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <p className="text-xs font-bold tracking-widest mb-2" style={{ color: "var(--green)" }}>DESTINATION REACHED</p>
          <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ color: "var(--text)" }}>You arrived at</h1>
          <h2 className="text-2xl sm:text-3xl font-bold mb-5 break-words" style={{ color: "var(--text-soft)" }}>{destLabel}</h2>
          <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
            Navigation complete. You moved safely through the space.
          </p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}
          className="grid grid-cols-3 gap-3 mb-8">
          {[
            { label: "Steps", value: "6" },
            { label: "Obstacles", value: "1" },
            { label: "Confidence", value: "91%" },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-2xl py-3"
              style={{ background: "rgba(29,154,104,0.1)", border: "1px solid rgba(29,154,104,0.24)" }}>
              <p className="text-lg font-bold" style={{ color: "var(--text)" }}>{value}</p>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{label}</p>
            </div>
          ))}
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }}
          className="flex flex-col gap-3">
          <button
            onClick={() => {
              if (voiceLoopOn) stopVoiceCommand(true);
              else startVoiceCommand();
            }}
            className="flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold transition-all hover:opacity-90"
            style={{ background: "rgba(12,154,176,0.12)", border: "1px solid rgba(12,154,176,0.28)", color: "var(--cyan)" }}
          >
            <Mic size={18} className={listening ? "animate-pulse" : ""} />
            {listening ? "Listening..." : voiceLoopOn ? "Voice On" : "Voice Command"}
          </button>
          <Link href="/demo"
            className="flex items-center justify-center gap-2 py-4 rounded-2xl text-white font-semibold transition-all hover:opacity-90"
            style={{ background: "var(--rose)", boxShadow: "0 10px 22px rgba(37,99,235,0.3)" }}>
            <RotateCcw size={18} /> Navigate Again
          </Link>
          <Link href="/sos"
            className="flex items-center justify-center gap-2 py-4 rounded-2xl font-semibold transition-all hover:opacity-80"
            style={{ background: "rgba(255,109,59,0.12)", border: "1px solid rgba(255,109,59,0.28)", color: "var(--rose-deep)" }}>
            <Phone size={18} /> Call Assistance
          </Link>
          <button
            className="flex items-center justify-center gap-2 py-4 rounded-2xl font-semibold transition-all hover:opacity-80"
            style={{ background: "rgba(18,35,45,0.04)", border: "1px solid rgba(18,35,45,0.1)", color: "var(--muted)" }}>
            <Bookmark size={18} /> Save Route
          </button>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}
          className="mt-8 flex items-center justify-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
          <Link href="/" className="flex items-center gap-2 hover:opacity-70 transition-opacity" style={{ color: "var(--muted)" }}>
            <Eye size={12} style={{ color: "var(--rose)" }} /> VisionNav AI
          </Link>
        </motion.div>
      </div>
    </main>
  );
}

export default function ArrivedPage() {
  return <Suspense><ArrivedContent /></Suspense>;
}
