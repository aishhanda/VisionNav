"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Phone, MapPin, Building2, ArrowLeft, Eye, CheckCircle, Mic } from "lucide-react";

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

const actions = [
  { icon: Phone,     label: "Call Emergency Contact", desc: "Instantly call your saved emergency contact.", color: "#D94A3B", bg: "rgba(217,74,59,0.12)", border: "rgba(217,74,59,0.35)" },
  { icon: MapPin,    label: "Share Live Location",    desc: "Send your exact location to your contact.",   color: "#0C9AB0", bg: "rgba(12,154,176,0.1)", border: "rgba(12,154,176,0.3)"  },
  { icon: Building2, label: "Contact Station Help",   desc: "Alert the nearest station staff member.",     color: "#1D9A68", bg: "rgba(29,154,104,0.1)", border: "rgba(29,154,104,0.3)" },
];

export default function SOSPage() {
  const [triggered, setTriggered] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceLoopOn, setVoiceLoopOn] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const loopRef = useRef(false);
  const router = useRouter();

  const triggerAction = useCallback((label: string) => {
    setTriggered(label);
    speak(`${label}. Request sent successfully.`);
  }, []);

  const speakHelp = useCallback(() => {
    speak("Emergency help screen. Say call emergency contact, share live location, contact station help, or go back.");
  }, []);

  const runVoiceCommand = useCallback((spoken: string) => {
    const text = spoken.toLowerCase();
    if (text.includes("call") || text.includes("emergency contact")) {
      triggerAction("Call Emergency Contact");
      return;
    }
    if (text.includes("share") || text.includes("location")) {
      triggerAction("Share Live Location");
      return;
    }
    if (text.includes("station") || text.includes("staff") || text.includes("help desk")) {
      triggerAction("Contact Station Help");
      return;
    }
    if (text.includes("back") || text.includes("return") || text.includes("navigate")) {
      speak("Going back to navigation.");
      setTimeout(() => router.push("/navigate"), 420);
      return;
    }
    if (text.includes("repeat") || text.includes("help")) {
      speakHelp();
      return;
    }
    speak("Command not recognized. Say help to hear available commands.");
  }, [router, speakHelp, triggerAction]);

  const stopVoiceCommand = useCallback((announce = true) => {
    loopRef.current = false;
    recRef.current?.stop();
    recRef.current = null;
    setListening(false);
    setVoiceLoopOn(false);
    if (announce) speak("Emergency voice commands stopped.");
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
    speak("Emergency voice commands enabled.");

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
    speakHelp();
    const t = window.setTimeout(() => startVoiceCommand(), 700);
    return () => window.clearTimeout(t);
  }, [speakHelp, startVoiceCommand]);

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
        <div className="w-80 h-80 rounded-full opacity-20 blur-3xl" style={{ background: "rgba(217,74,59,0.28)" }} />
      </div>

      <div className="depth-card depth-card-dark relative z-10 max-w-md w-full rounded-3xl p-6 sm:p-8"
        style={{ background: "var(--surface)", border: "1px solid var(--border-mid)", boxShadow: "0 18px 44px rgba(18,35,45,0.1)" }}>

        <div className="flex items-center justify-between gap-3 mb-8">
          <Link href="/navigate" className="flex items-center gap-2 text-sm font-medium hover:opacity-60 transition-opacity"
            style={{ color: "var(--text-soft)" }}>
            <ArrowLeft size={16} /> Back
          </Link>
          <Link href="/" className="flex items-center gap-2 font-bold text-sm hover:opacity-70 transition-opacity"
            style={{ color: "var(--text)" }}>
            <Eye size={16} style={{ color: "var(--rose)" }} /> VisionNav AI
          </Link>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="text-center mb-10">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ background: "rgba(217,74,59,0.14)", border: "2px solid rgba(217,74,59,0.34)" }}>
              <Phone size={28} style={{ color: "var(--rose)" }} />
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ color: "var(--text)" }}>Emergency Help</h1>
            <p className="text-sm" style={{ color: "var(--muted)" }}>One tap to get immediate assistance.</p>
          </div>

          <button
            onClick={() => {
              if (voiceLoopOn) stopVoiceCommand(true);
              else startVoiceCommand();
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-semibold mb-4"
            style={{ background: "rgba(12,154,176,0.1)", border: "1px solid rgba(12,154,176,0.28)", color: "var(--cyan)" }}
          >
            <Mic size={16} className={listening ? "animate-pulse" : ""} />
            {listening ? "Listening..." : voiceLoopOn ? "Voice On" : "Voice Command"}
          </button>

          <div className="flex flex-col gap-3">
            {actions.map(({ icon: Icon, label, desc, color, bg, border }) => (
              <motion.button key={label} whileTap={{ scale: 0.97 }}
                onClick={() => triggerAction(label)}
                className="flex items-center gap-4 p-5 rounded-2xl text-left w-full transition-all hover:scale-[1.01]"
                style={{ background: bg, border: `1px solid ${border}`, boxShadow: "0 10px 24px rgba(18,35,45,0.08)" }}>
                <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ background: `${color}20` }}>
                  <Icon size={22} style={{ color }} />
                </div>
                <div>
                  <p className="font-semibold text-sm" style={{ color: "var(--text)" }}>{label}</p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{desc}</p>
                </div>
              </motion.button>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link href="/demo" className="text-sm font-medium hover:opacity-60 transition-opacity"
              style={{ color: "var(--text-soft)" }}>
              Return to Navigation
            </Link>
          </div>
        </motion.div>
      </div>

      <AnimatePresence>
        {triggered && (
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl w-[calc(100vw-2rem)] max-w-sm"
            style={{ background: "var(--rose)", boxShadow: "0 12px 26px rgba(37,99,235,0.35)" }}>
            <CheckCircle size={20} className="text-white flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-white font-semibold text-sm truncate">{triggered}</p>
              <p className="text-white/70 text-xs">Request sent successfully</p>
            </div>
            <button onClick={() => setTriggered(null)} className="ml-auto text-white/60 hover:text-white text-xl leading-none">×</button>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
