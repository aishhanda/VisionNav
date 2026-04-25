"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import TiltCard from "@/components/TiltCard";
import {
  Eye, ArrowLeft, ArrowRight, MapPin,
  Search, X, Loader2, Mic, LocateFixed,
} from "lucide-react";

const MapPreview = dynamic(() => import("@/components/MapPreview"), { ssr: false });
const PERMISSION_GATE_KEY = "visionnav-first-permission-gate-v1";
const WAKE_WINDOW_MS = 16000;
const CONFIDENCE_FLOOR = 0.2;

interface Suggestion { display_name: string; lat: string; lon: string; }
interface SpeechRecognitionResultShape {
  results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous?: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultShape) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;
type CameraAccessState = "idle" | "requesting" | "granted" | "denied" | "unsupported";

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-IN"; u.rate = 0.95; u.volume = 1;
  window.speechSynthesis.speak(u);
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

async function searchSuggestions(query: string): Promise<Suggestion[]> {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&countrycodes=in&format=json&limit=5`,
    { headers: { "Accept-Language": "en" } }
  );
  return res.json();
}

function PlaceInput({ label, placeholder, color, value, onSelect, onClear, onVoiceIntent }: {
  label: string; placeholder: string; color: string;
  value: string; onSelect: (s: Suggestion) => void; onClear: () => void;
  onVoiceIntent?: () => void;
}) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputValue = value || query;

  const doSearch = useCallback((q: string) => {
    setQuery(q);
    if (debounce.current) clearTimeout(debounce.current);
    if (q.length < 3) { setSuggestions([]); setOpen(false); return; }
    debounce.current = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await searchSuggestions(q);
        setSuggestions(data); setOpen(true);
      } catch { /**/ }
      setLoading(false);
    }, 400);
  }, []);

  const startVoice = () => {
    if (onVoiceIntent) {
      onVoiceIntent();
      return;
    }

    const SR = getSpeechRecognitionCtor();
    if (!SR) { alert("Voice input not supported in this browser."); return; }
    if (listening) { recognitionRef.current?.stop(); setListening(false); return; }
    const rec = new SR();
    rec.lang = "en-IN"; rec.interimResults = false; rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    const fieldLabel = label ? label.toLowerCase() : "start";
    speak(`Say the ${fieldLabel} location`);
    rec.onstart = () => setListening(true);
    rec.onend   = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (e) => doSearch(e.results[0][0].transcript);
    rec.start();
  };

  const pick = (s: Suggestion) => {
    setQuery(s.display_name.split(",").slice(0, 2).join(","));
    setSuggestions([]); setOpen(false);
    onSelect(s);
    speak(`${label} set to ${s.display_name.split(",")[0]}`);
  };

  const clear = () => { setQuery(""); setSuggestions([]); setOpen(false); onClear(); };

  return (
    <div className="relative">
      <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: "var(--subtle)" }}>{label}</p>
      <div className="flex items-center gap-2 px-4 py-3 rounded-2xl transition-all"
        style={{ background: "var(--surface)", border: `2px solid ${value ? color : "var(--border-mid)"}` }}>
        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: color }} />
        <input className="flex-1 text-sm font-medium outline-none bg-transparent" style={{ color: "var(--text)" }}
          placeholder={placeholder} value={inputValue} onChange={e => doSearch(e.target.value)} />
        {loading && <Loader2 size={14} className="animate-spin flex-shrink-0" style={{ color: "var(--subtle)" }} />}
        {!loading && query && <button onClick={clear} className="flex-shrink-0"><X size={14} style={{ color: "var(--subtle)" }} /></button>}
        {!loading && !query && <Search size={14} className="flex-shrink-0" style={{ color: "var(--subtle)" }} />}
        <button onClick={startVoice}
          className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all"
          style={{ background: listening ? `${color}20` : "transparent", border: `1.5px solid ${listening ? color : "var(--border-mid)"}` }}>
          <Mic size={14} style={{ color: listening ? color : "var(--subtle)" }} className={listening ? "animate-pulse" : ""} />
        </button>
      </div>

      <AnimatePresence>
        {listening && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="absolute right-0 mt-1 flex items-center gap-2 px-3 py-1.5 rounded-xl z-50"
            style={{ background: `${color}15`, border: `1px solid ${color}40` }}>
            <div className="flex items-end gap-0.5 h-3">
              {[2,4,6,4,2].map((h, i) => (
                <motion.div key={i} className="w-0.5 rounded-full" style={{ background: color }}
                  animate={{ height: [h, h*2.5, h] }} transition={{ duration: 0.5, delay: i*0.08, repeat: Infinity }} />
              ))}
            </div>
            <span className="text-xs font-semibold" style={{ color }}>Listening...</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && suggestions.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="absolute left-0 right-0 z-50 mt-1 rounded-2xl overflow-hidden shadow-xl"
            style={{ background: "var(--surface)", border: "1px solid var(--border-mid)" }}>
            {suggestions.map((s, i) => (
              <button key={i} onClick={() => pick(s)}
                className="w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b last:border-0"
                style={{ borderColor: "var(--border)", background: "transparent" }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--surface2)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                <MapPin size={14} className="mt-0.5 flex-shrink-0" style={{ color }} />
                <span className="text-xs leading-snug" style={{ color: "var(--text)" }}>{s.display_name}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

type ConversationStep = "idle" | "from" | "confirm-from" | "to" | "confirm-to" | "confirm";

function normalizeVoiceText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAffirmative(text: string): boolean {
  return /\b(yes|yeah|yup|correct|confirm|right|ok|okay)\b/.test(text);
}

function isNegative(text: string): boolean {
  return /\b(no|nope|wrong|change|not correct)\b/.test(text);
}

function containsWakeWord(raw: string): boolean {
  const text = normalizeVoiceText(raw);
  return /\b(?:hey\s+|ok\s+|hello\s+)?(?:nav|na|nev|nave)\b/.test(text) || /\b(?:hey\s+|ok\s+|hello\s+)now\b/.test(text);
}

function containsWakeIntent(raw: string): boolean {
  const text = normalizeVoiceText(raw);
  const compact = text.replace(/\s+/g, "");

  if (containsWakeWord(text) || /\bnav\b/.test(text)) return true;
  if (text.includes("start listening") || text.includes("start listing")) return true;
  if (
    compact.includes("startlistening") ||
    compact.includes("startlisting") ||
    compact.includes("startlistning") ||
    compact.includes("statlistening") ||
    compact.includes("statlisting")
  ) return true;
  return false;
}

function stripWakeWord(raw: string): string {
  return normalizeVoiceText(raw)
    .replace(/\b(?:hey\s+|ok\s+|hello\s+)?(?:nav|na|nev|nave)\b/g, " ")
    .replace(/\b(?:hey\s+|ok\s+|hello\s+)now\b/g, " ")
    .replace(/\bstart\s+listening\b/g, " ")
    .replace(/\bstart\s+listing\b/g, " ")
    .replace(/\bstat\s+listening\b/g, " ")
    .replace(/\bstat\s+listing\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type DemoVoiceCommand =
  | { kind: "from-to"; fromQuery: string; toQuery: string }
  | { kind: "from"; query: string }
  | { kind: "to"; query: string }
  | { kind: "location"; query: string }
  | { kind: "camera" }
  | { kind: "gps" }
  | { kind: "start" }
  | { kind: "help" }
  | { kind: "stop" }
  | { kind: "unknown" };

function parseDemoVoiceCommand(raw: string): DemoVoiceCommand {
  const text = normalizeVoiceText(raw);

  if (!text) return { kind: "unknown" };

  if (text.includes("stop listening") || text.includes("stop voice") || text === "stop") {
    return { kind: "stop" };
  }

  if (text.includes("help") || text.includes("commands") || text.includes("repeat")) {
    return { kind: "help" };
  }

  if (text.includes("use my location") || text.includes("current location") || text.includes("my location")) {
    return { kind: "gps" };
  }

  if (text.includes("camera access") || text.includes("enable camera") || text.includes("allow camera") || text.includes("camera on") || text.includes("start camera")) {
    return { kind: "camera" };
  }

  if (text.includes("start navigation") || text.includes("begin navigation") || text.includes("start route") || text.includes("lets go")) {
    return { kind: "start" };
  }

  const fromToMatch = text.match(/(?:^| )(?:from|start from|origin) (.+?) (?:to|towards|destination) (.+)$/);
  if (fromToMatch?.[1] && fromToMatch?.[2]) {
    return { kind: "from-to", fromQuery: fromToMatch[1].trim(), toQuery: fromToMatch[2].trim() };
  }

  const fromMatch = text.match(/(?:^| )(?:from|start from|origin) (.+)$/);
  if (fromMatch?.[1]) return { kind: "from", query: fromMatch[1].trim() };

  const toMatch = text.match(/(?:^| )(?:to|go to|destination) (.+)$/);
  if (toMatch?.[1]) return { kind: "to", query: toMatch[1].trim() };

  if (text.length >= 3) return { kind: "location", query: text };

  return { kind: "unknown" };
}

export default function DemoPage() {
  const [from, setFrom] = useState<Suggestion | null>(null);
  const [to, setTo]     = useState<Suggestion | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [fromSource, setFromSource] = useState<"manual" | "gps">("manual");
  const [cameraAccess, setCameraAccess] = useState<CameraAccessState>("idle");
  const [assistantEnabled, setAssistantEnabled] = useState(false);
  const [, setAssistantListening] = useState(false);
  const [, setAssistantHeard] = useState("");
  const [, setAssistantFeedback] = useState("Tap Start Voice, then say nav to wake assistant.");
  const [conversationStep, setConversationStep] = useState<ConversationStep>("idle");
  const assistantRecRef = useRef<SpeechRecognitionLike | null>(null);
  const assistantLoopRef = useRef(false);
  const assistantAutoStartTriedRef = useRef(false);
  const autoStartTriggeredRef = useRef(false);
  const navigationStartingRef = useRef(false);
  const wakeWindowUntilRef = useRef(0);
  const lastUnknownAtRef = useRef(0);
  const router = useRouter();

  const handleUseMyLocation = useCallback(async (onSuccess?: () => void) => {
    if (typeof window === "undefined") return;

    if (!navigator.geolocation) {
      alert("GPS not supported");
      speak("GPS is not supported on this device.");
      setAssistantFeedback("GPS not supported on this device.");
      return;
    }

    if (!window.isSecureContext) {
      alert("Location requires HTTPS in this browser.");
      speak("Location requires HTTPS in this browser.");
      setAssistantFeedback("Location requires HTTPS. Open app on a secure URL.");
      return;
    }

    const readGeoPermission = async (): Promise<PermissionState | "unknown"> => {
      if (!navigator.permissions?.query) return "unknown";
      try {
        const result = await navigator.permissions.query({ name: "geolocation" as PermissionName });
        return result.state;
      } catch {
        return "unknown";
      }
    };

    speak("Getting your current location.");
    setAssistantFeedback("Getting current location...");
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`, { headers: { "Accept-Language": "en" } });
          const data = await res.json();
          setFrom({ display_name: data.display_name, lat: String(lat), lon: String(lon) });
          speak(`Start location set to ${data.display_name.split(",")[0]}.`);
          setAssistantFeedback(`Start set: ${data.display_name.split(",")[0]}`);
        } catch {
          setFrom({ display_name: "My Location", lat: String(lat), lon: String(lon) });
          setAssistantFeedback("Start set: My Location");
        }
        setFromSource("gps");
        setGpsLoading(false);
        onSuccess?.();
      },
      async (error: GeolocationPositionError) => {
        const permission = await readGeoPermission();

        if (permission === "denied") {
          alert("Location is blocked for this site. Allow it in browser settings.");
          speak("Location is blocked for this site. Allow it in browser settings.");
          setAssistantFeedback("GPS blocked in browser settings.");
          setGpsLoading(false);
          return;
        }

        if (error.code === 2 || error.code === 3) {
          alert("Could not detect GPS signal. Turn on phone location and retry.");
          speak("I could not detect GPS signal. Turn on phone location and retry.");
          setAssistantFeedback("No GPS signal. Turn on phone location and retry.");
          setGpsLoading(false);
          return;
        }

        alert("Could not get location. Check browser and phone location settings.");
        speak("I could not read your location. Please check browser and phone location settings.");
        setAssistantFeedback("Could not read GPS. Check browser and phone settings.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 }
    );
  }, []);

  const requestCameraAccess = useCallback(async () => {
    if (typeof window === "undefined") return false;

    if (!window.isSecureContext) {
      setCameraAccess("denied");
      speak("Camera requires HTTPS in this browser.");
      setAssistantFeedback("Camera needs HTTPS. Open app on secure URL.");
      return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraAccess("unsupported");
      speak("Camera is not supported in this browser.");
      setAssistantFeedback("Camera not supported in this browser.");
      return false;
    }

    const readCameraPermission = async (): Promise<PermissionState | "unknown"> => {
      if (!navigator.permissions?.query) return "unknown";
      try {
        const result = await navigator.permissions.query({ name: "camera" as PermissionName });
        return result.state;
      } catch {
        return "unknown";
      }
    };

    setCameraAccess("requesting");
    setAssistantFeedback("Requesting camera access...");

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      stream.getTracks().forEach((track) => track.stop());
      setCameraAccess("granted");
      speak("Camera access granted and ready.");
      setAssistantFeedback("Camera access granted.");
      return true;
    } catch {
      const permission = await readCameraPermission();
      if (permission === "denied") {
        setCameraAccess("denied");
        speak("Camera is blocked for this site. Allow it in browser settings.");
        setAssistantFeedback("Camera blocked in browser settings.");
      } else {
        setCameraAccess("unsupported");
        setAssistantFeedback("Could not open camera. Check phone camera availability.");
      }
      return false;
    }
  }, []);

  const startNavigation = useCallback(async () => {
    if (!from || !to) {
      speak("Please set start and destination before starting navigation.");
      setAssistantFeedback("Missing start or destination.");
      return false;
    }

    if (navigationStartingRef.current) return false;
    navigationStartingRef.current = true;

    let cameraReady = cameraAccess === "granted";
    if (!cameraReady && cameraAccess !== "denied" && cameraAccess !== "unsupported") {
      setAssistantFeedback("Preparing camera for navigation...");
      cameraReady = await requestCameraAccess();
    }

    speak("Starting navigation. Please wait.");
    const params = new URLSearchParams({
      fromLat: from.lat, fromLon: from.lon,
      fromLabel: from.display_name.split(",").slice(0, 2).join(","),
      toLat: to.lat, toLon: to.lon,
      toLabel: to.display_name.split(",").slice(0, 2).join(","),
      mode: "detailed",
      gps: fromSource === "gps" ? "live" : "manual",
      cam: cameraReady ? "1" : "0",
      handsfree: "1",
    });
    router.push(`/navigate?${params.toString()}`);
    window.setTimeout(() => {
      navigationStartingRef.current = false;
    }, 2500);
    setAssistantFeedback(cameraReady ? "Starting navigation with camera..." : "Starting navigation...");
    return true;
  }, [cameraAccess, from, to, fromSource, requestCameraAccess, router]);

  const speakCurrentSetup = useCallback(() => {
    const fromLabel = from ? from.display_name.split(",")[0] : "not selected";
    const toLabel = to ? to.display_name.split(",")[0] : "not selected";
    const sourceLabel = fromSource === "gps" ? "live GPS" : "manual";
    speak(`Current setup. Start: ${fromLabel} from ${sourceLabel}. Destination: ${toLabel}.`);
  }, [from, to, fromSource]);

  const applyVoicePlace = useCallback(async (field: "from" | "to", query: string) => {
    if (query.length < 3) {
      speak("Please say a longer location name.");
      setAssistantFeedback("Location too short. Try again.");
      return false;
    }
    speak(`Searching ${field === "from" ? "start" : "destination"} for ${query}.`);
    setAssistantFeedback(`Searching ${field}: ${query}`);
    try {
      const data = await searchSuggestions(query);
      const first = data[0];
      if (!first) {
        speak(`I could not find ${query}. Please try another place.`);
        setAssistantFeedback(`No result for ${query}`);
        return false;
      }

      if (field === "from") {
        setFrom(first);
        setFromSource("manual");
      } else {
        setTo(first);
      }
      speak(`${field === "from" ? "Start" : "Destination"} set to ${first.display_name.split(",")[0]}.`);
      setAssistantFeedback(`${field === "from" ? "Start" : "Destination"} set: ${first.display_name.split(",")[0]}`);
      return true;
    } catch {
      speak("Search failed. Please check internet and try again.");
      setAssistantFeedback("Search failed. Check internet.");
      return false;
    }
  }, []);

  const stopAssistant = useCallback((announce = true) => {
    assistantLoopRef.current = false;
    wakeWindowUntilRef.current = 0;
    assistantRecRef.current?.stop();
    assistantRecRef.current = null;
    setAssistantEnabled(false);
    setAssistantListening(false);
    setConversationStep("idle");
    if (announce) speak("Voice assistant stopped.");
    setAssistantFeedback("Voice assistant stopped.");
  }, []);

  const promptConversationStep = useCallback((next?: ConversationStep) => {
    const resolved: ConversationStep = next || (!from ? "from" : !to ? "to" : "confirm");
    setConversationStep(resolved);

    if (resolved === "from") {
      speak("Wake word detected. Tell me your starting place, or say use my location.");
      setAssistantFeedback("Wake active: waiting for start location.");
      return;
    }

    if (resolved === "confirm-from") {
      const fromLabel = from?.display_name.split(",")[0] || "unknown";
      speak(`I heard start location as ${fromLabel}. Say yes to continue or no to change.`);
      setAssistantFeedback("Wake active: confirm start location.");
      return;
    }

    if (resolved === "to") {
      speak("Now tell me your destination.");
      setAssistantFeedback("Wake active: waiting for destination.");
      return;
    }

    if (resolved === "confirm-to") {
      const toLabel = to?.display_name.split(",")[0] || "unknown";
      speak(`I heard destination as ${toLabel}. Say yes to continue or no to change.`);
      setAssistantFeedback("Wake active: confirm destination.");
      return;
    }

    speak("Setup complete. Navigation starts automatically now.");
    setAssistantFeedback("Setup complete. Starting navigation.");
  }, [from, to]);

  const handleAssistantCommand = useCallback(async (spoken: string) => {
    const now = Date.now();
    const wakeDetected = containsWakeIntent(spoken);
    const rawWithoutWake = wakeDetected ? stripWakeWord(spoken) : "";
    const normalizedWithoutWake = rawWithoutWake || normalizeVoiceText(spoken);
    const wantsChangeFrom = normalizedWithoutWake.includes("change start") || normalizedWithoutWake.includes("change from") || normalizedWithoutWake.includes("change origin");
    const wantsChangeTo = normalizedWithoutWake.includes("change destination") || normalizedWithoutWake.includes("change to");
    const saidYes = isAffirmative(normalizedWithoutWake);
    const saidNo = isNegative(normalizedWithoutWake);

    if (wakeDetected) {
      wakeWindowUntilRef.current = now + WAKE_WINDOW_MS;
    }

    if (wakeDetected && !rawWithoutWake) {
      promptConversationStep();
      setAssistantHeard(spoken);
      return;
    }

    const effectiveSpoken = wakeDetected ? rawWithoutWake : spoken;
    const command = parseDemoVoiceCommand(effectiveSpoken);
    const outsideWakeWindow = now > wakeWindowUntilRef.current;

    if (command.kind === "unknown" && !wakeDetected && conversationStep === "idle" && outsideWakeWindow) {
      setAssistantFeedback("Waiting for wake word: nav.");
      return;
    }

    if (command.kind !== "stop") {
      wakeWindowUntilRef.current = now + WAKE_WINDOW_MS;
    }

    setAssistantHeard(spoken);

    if (command.kind === "help") {
      speak("Say nav to wake me, then I will ask start location and destination one by one. You can say yes or no to confirm each step, then navigation starts automatically and camera opens automatically.");
      speakCurrentSetup();
      setAssistantFeedback("Help played. Waiting for your command.");
      return;
    }

    if (command.kind === "stop") {
      stopAssistant(true);
      return;
    }

    if (conversationStep === "confirm-from") {
      if (saidYes) {
        promptConversationStep("to");
        return;
      }

      if (saidNo || wantsChangeFrom) {
        setFrom(null);
        setFromSource("manual");
        promptConversationStep("from");
        return;
      }

      speak("Please say yes to continue, or no to change your start location.");
      setAssistantFeedback("Wake active: confirm start with yes or no.");
      return;
    }

    if (conversationStep === "confirm-to") {
      if (saidYes) {
        promptConversationStep("confirm");
        return;
      }

      if (saidNo || wantsChangeTo) {
        setTo(null);
        promptConversationStep("to");
        return;
      }

      speak("Please say yes to continue, or no to change your destination.");
      setAssistantFeedback("Wake active: confirm destination with yes or no.");
      return;
    }

    if (conversationStep === "confirm") {
      if (wantsChangeFrom) {
        setFrom(null);
        setFromSource("manual");
        promptConversationStep("from");
        return;
      }

      if (wantsChangeTo) {
        setTo(null);
        promptConversationStep("to");
        return;
      }

      if (command.kind === "start") {
        await startNavigation();
        return;
      }

      speak("Navigation starts automatically once both places are set. Say change start or change destination to edit.");
      setAssistantFeedback("Auto start is on. Say change start or change destination.");
      return;
    }

    if (command.kind === "gps") {
      handleUseMyLocation(() => {
        promptConversationStep("confirm-from");
      });
      return;
    }

    if (command.kind === "camera") {
      await requestCameraAccess();
      return;
    }

    if (command.kind === "start") {
      if (!from) {
        promptConversationStep("from");
        return;
      }

      if (!to) {
        promptConversationStep("to");
        return;
      }

      promptConversationStep("confirm");
      await startNavigation();
      return;
    }

    if (command.kind === "from-to") {
      const fromOk = await applyVoicePlace("from", command.fromQuery);
      if (fromOk) {
        const toOk = await applyVoicePlace("to", command.toQuery);
        if (toOk && conversationStep !== "idle") {
          promptConversationStep("confirm");
        }
      }
      return;
    }

    if (command.kind === "from") {
      const fromOk = await applyVoicePlace("from", command.query);
      if (fromOk) {
        promptConversationStep("confirm-from");
      }
      return;
    }

    if (command.kind === "to") {
      if (!from && conversationStep !== "to") {
        speak("Please set your start location first.");
        promptConversationStep("from");
        return;
      }

      const toOk = await applyVoicePlace("to", command.query);
      if (toOk) {
        promptConversationStep("confirm-to");
      }
      return;
    }

    if (command.kind === "location") {
      if (!from) {
        const fromOk = await applyVoicePlace("from", command.query);
        if (fromOk) {
          promptConversationStep("confirm-from");
        }
        return;
      }

      if (!to) {
        const toOk = await applyVoicePlace("to", command.query);
        if (toOk) {
          promptConversationStep("confirm-to");
        }
        return;
      }
      speak("Both start and destination are already set. Navigation will start automatically.");
      setAssistantFeedback("Start and destination already set.");
      return;
    }

    if (conversationStep === "from" && normalizedWithoutWake.length >= 3) {
      const fromOk = await applyVoicePlace("from", normalizedWithoutWake);
      if (fromOk) promptConversationStep("confirm-from");
      return;
    }

    if (conversationStep === "to" && normalizedWithoutWake.length >= 3) {
      const toOk = await applyVoicePlace("to", normalizedWithoutWake);
      if (toOk) promptConversationStep("confirm-to");
      return;
    }

    if (conversationStep === "idle") {
      if (wakeDetected) {
        promptConversationStep();
      } else {
        setAssistantFeedback("Waiting for wake word: nav.");
      }
      return;
    }

    if (now - lastUnknownAtRef.current > 4500) {
      lastUnknownAtRef.current = now;
      speak("Command not recognized. Say help to hear available commands.");
      setAssistantFeedback("Command not recognized. Say help.");
    } else {
      setAssistantFeedback("Listening for wake and route commands.");
    }
  }, [applyVoicePlace, conversationStep, from, handleUseMyLocation, promptConversationStep, requestCameraAccess, speakCurrentSetup, startNavigation, stopAssistant, to]);

  const startAssistant = useCallback(() => {
    const SR = getSpeechRecognitionCtor();
    if (!SR) {
      alert("Voice input not supported in this browser.");
      speak("Voice assistant is not supported in this browser.");
      setAssistantFeedback("Voice input not supported in this browser.");
      return;
    }

    if (assistantLoopRef.current) return;
    assistantLoopRef.current = true;
    setAssistantEnabled(true);
    speak("Voice assistant enabled. Tap mic and speak start, then destination.");
    setAssistantFeedback("Voice assistant started. Tap mic to begin guided setup.");

    const listenOnce = () => {
      if (!assistantLoopRef.current) return;
      const rec = new SR();
      assistantRecRef.current = rec;
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onstart = () => setAssistantListening(true);
      rec.onerror = () => {
        setAssistantListening(false);
        setAssistantFeedback("Microphone error. Please allow permission and try again.");
      };
      rec.onresult = (event) => {
        const heardAlt = event.results[0]?.[0];
        if (!heardAlt?.transcript) return;
        const text = heardAlt.transcript;
        setAssistantHeard(text);
        const wakeLike = containsWakeIntent(text);
        const parsed = parseDemoVoiceCommand(text);
        if (
          typeof heardAlt.confidence === "number" &&
          heardAlt.confidence > 0 &&
          heardAlt.confidence < CONFIDENCE_FLOOR &&
          !wakeLike &&
          parsed.kind === "unknown"
        ) {
          setAssistantFeedback("Ignoring low confidence background voice.");
          return;
        }
        void handleAssistantCommand(text);
      };
      rec.onend = () => {
        setAssistantListening(false);
        if (!assistantLoopRef.current) return;
        const tryRestart = () => {
          if (!assistantLoopRef.current) return;
          if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
            window.setTimeout(tryRestart, 420);
            return;
          }
          listenOnce();
        };
        window.setTimeout(tryRestart, 280);
      };
      rec.start();
    };

    listenOnce();
  }, [handleAssistantCommand]);

  const startGuidedVoiceSetup = useCallback(() => {
    if (!assistantEnabled) {
      startAssistant();
    }

    wakeWindowUntilRef.current = Date.now() + WAKE_WINDOW_MS;

    if (!from) {
      promptConversationStep("from");
      return;
    }

    if (!to) {
      promptConversationStep("to");
      return;
    }

    promptConversationStep("confirm");
  }, [assistantEnabled, from, promptConversationStep, startAssistant, to]);

  useEffect(() => {
    if (
      assistantAutoStartTriedRef.current ||
      assistantEnabled ||
      typeof window === "undefined"
    ) {
      return;
    }

    if (localStorage.getItem(PERMISSION_GATE_KEY) !== "done") return;

    const tryAutoStart = async () => {
      let shouldTry = true;
      if (navigator.permissions?.query) {
        try {
          const permission = await navigator.permissions.query({ name: "microphone" as PermissionName });
          shouldTry = permission.state !== "denied";
        } catch {
          shouldTry = true;
        }
      }

      if (!shouldTry) return;
      assistantAutoStartTriedRef.current = true;
      startAssistant();
    };

    void tryAutoStart();
  }, [assistantEnabled, startAssistant]);

  useEffect(() => {
    return () => {
      assistantLoopRef.current = false;
      assistantRecRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!from || !to) {
      autoStartTriggeredRef.current = false;
      return;
    }

    if (autoStartTriggeredRef.current) return;

    autoStartTriggeredRef.current = true;
    void (async () => {
      const started = await startNavigation();
      if (!started) {
        autoStartTriggeredRef.current = false;
      }
    })();
  }, [from, to, startNavigation]);

  const canStart = Boolean(from && to);

  return (
    <main className="surface-grid min-h-screen py-8 sm:py-12 px-4 sm:px-6" style={{ background: "var(--bg)" }}>
      <div className="max-w-6xl mx-auto">

        <div className="flex items-center justify-between gap-3 mb-8">
          <Link href="/" className="flex items-center gap-2 text-sm font-medium hover:opacity-60 transition-opacity"
            style={{ color: "var(--text-soft)" }}>
            <ArrowLeft size={16} /> Back
          </Link>
          <Link href="/" className="flex items-center gap-2 font-bold text-sm hover:opacity-70 transition-opacity"
            style={{ color: "var(--text)" }}>
            <Eye size={17} style={{ color: "var(--rose)" }} /> VisionNav AI
          </Link>
        </div>

        <div className="grid xl:grid-cols-[1.1fr_0.9fr] gap-6 items-start">

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
            className="depth-card rounded-3xl p-6 sm:p-8"
            style={{ background: "var(--surface)", border: "1px solid var(--border-mid)", boxShadow: "0 16px 40px rgba(18,35,45,0.1)" }}>

          <p className="text-xs font-bold tracking-widest mb-1" style={{ color: "var(--rose-deep)" }}>START NAVIGATION</p>
          <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ color: "var(--text)" }}>Where are you going?</h1>
          <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
            Type or <span style={{ color: "var(--rose)", fontWeight: 700 }}>tap the mic</span> to speak any location in India.
          </p>

          <div className="xl:hidden rounded-2xl p-3 mb-5"
            style={{ background: "rgba(249,136,147,0.08)", border: "1px solid rgba(212,95,111,0.24)" }}>
            <p className="text-[11px] font-bold tracking-[0.16em] mb-2" style={{ color: "var(--rose-deep)" }}>
              QUICK STEPS FOR PHONE
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: "1", label: "Start", done: Boolean(from) },
                { id: "2", label: "To", done: Boolean(to) },
                { id: "3", label: "Camera", done: cameraAccess === "granted" },
                { id: "4", label: "Go", done: canStart },
              ].map((step) => (
                <div
                  key={step.id}
                  className="rounded-xl px-2 py-2 text-center"
                  style={{
                    background: step.done ? "rgba(29,154,104,0.14)" : "rgba(255,255,255,0.7)",
                    border: step.done ? "1px solid rgba(29,154,104,0.28)" : "1px solid var(--border-mid)",
                  }}
                >
                  <p className="text-[10px] font-black leading-none" style={{ color: step.done ? "var(--green)" : "var(--subtle)" }}>{step.id}</p>
                  <p className="text-[10px] font-semibold mt-1 leading-none" style={{ color: "var(--text)" }}>{step.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4 mb-5">
            <div className="depth-card rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.74)", border: "1px solid var(--border-mid)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.16em] px-2 py-1 rounded-full"
                    style={{ color: "var(--rose)", background: "rgba(249,136,147,0.14)", border: "1px solid rgba(212,95,111,0.26)" }}>
                    Step 1
                  </span>
                  <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--subtle)" }}>Set Start</p>
                  {fromSource === "gps" && from && (
                    <span
                      className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full"
                      style={{ color: "var(--cyan)", border: "1px solid rgba(12,154,176,0.28)", background: "rgba(12,154,176,0.12)" }}
                    >
                      Live GPS
                    </span>
                  )}
                </div>
                <button onClick={handleUseMyLocation} disabled={gpsLoading}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all"
                  style={{ background: "rgba(12,154,176,0.12)", color: "var(--cyan)", border: "1px solid rgba(12,154,176,0.28)" }}>
                  {gpsLoading ? <Loader2 size={12} className="animate-spin" /> : <LocateFixed size={12} />}
                  {gpsLoading ? "Getting location..." : "Use my location"}
                </button>
              </div>
              <PlaceInput label="From" placeholder="Search or speak starting point..."
                color="#E8919A" value={from?.display_name || ""}
                onVoiceIntent={startGuidedVoiceSetup}
                onSelect={(s) => { setFrom(s); setFromSource("manual"); }}
                onClear={() => { setFrom(null); setFromSource("manual"); }} />
            </div>

            <div className="depth-card rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.74)", border: "1px solid var(--border-mid)" }}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[10px] font-black uppercase tracking-[0.16em] px-2 py-1 rounded-full"
                  style={{ color: "var(--rose)", background: "rgba(249,136,147,0.14)", border: "1px solid rgba(212,95,111,0.26)" }}>
                  Step 2
                </span>
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--subtle)" }}>Set Destination</p>
              </div>
              <PlaceInput label="To" placeholder="Search or speak destination..."
                color="#C4606A" value={to?.display_name || ""}
                onVoiceIntent={startGuidedVoiceSetup}
                onSelect={setTo} onClear={() => setTo(null)} />
            </div>
          </div>

          <div className="depth-card rounded-2xl p-3 sm:p-4 mb-6" style={{ background: "rgba(255,255,255,0.78)", border: "1px solid var(--border-mid)" }}>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-[10px] font-black uppercase tracking-[0.16em] px-2 py-1 rounded-full"
                style={{ color: "var(--rose)", background: "rgba(249,136,147,0.14)", border: "1px solid rgba(212,95,111,0.26)" }}>
                Step 4
              </span>
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--subtle)" }}>Preview Route</p>
            </div>
            <TiltCard className="w-full h-[180px] sm:h-[220px] rounded-2xl overflow-hidden" maxTilt={5}>
              <div className="w-full h-full" style={{ border: "1px solid var(--border-mid)" }}>
                <MapPreview
                  fromLat={from ? parseFloat(from.lat) : undefined}
                  fromLon={from ? parseFloat(from.lon) : undefined}
                  fromLabel={from ? from.display_name.split(",")[0] : undefined}
                  toLat={to ? parseFloat(to.lat) : undefined}
                  toLon={to ? parseFloat(to.lon) : undefined}
                  toLabel={to ? to.display_name.split(",")[0] : undefined}
                />
              </div>
            </TiltCard>
          </div>

            <button disabled={!canStart} onClick={() => { void startNavigation(); }}
              className="w-full flex items-center justify-center gap-3 py-4 sm:py-5 rounded-2xl font-bold text-base sm:text-lg transition-all"
              style={{
                background: canStart ? "var(--rose)" : "var(--surface2)",
                color: canStart ? "white" : "var(--subtle)",
                boxShadow: canStart ? "0 12px 24px rgba(37,99,235,0.28)" : "none",
              }}>
              <MapPin size={20} /> Start Navigation <ArrowRight size={20} />
            </button>
          </motion.div>

          <div className="hidden xl:block space-y-5">
            <motion.article
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="depth-card rounded-3xl p-4"
              style={{ background: "rgba(255,250,241,0.9)", border: "1px solid var(--border-mid)" }}
            >
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden mb-3" style={{ border: "1px solid var(--border-mid)" }}>
                <Image src="/scene-corridor.svg" alt="Prototype corridor navigation storyboard" fill sizes="(max-width: 1280px) 100vw, 40vw" loading="eager" className="object-cover" />
              </div>
              <p className="note-script text-sm" style={{ color: "var(--rose-dark)" }}>Designer note</p>
              <p className="text-sm font-semibold mt-1" style={{ color: "var(--text)" }}>What users notice first: calm voice timing.</p>
              <p className="text-xs mt-1.5" style={{ color: "var(--muted)" }}>
                This scene card mirrors real hallway clutter so route preview and cue priority stay realistic.
              </p>
            </motion.article>
          </div>
        </div>
      </div>
    </main>
  );
}
