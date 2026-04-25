"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Mic, MicOff, Volume2, VolumeX, Ear, CircleHelp, ChevronDown, ChevronUp } from "lucide-react";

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

interface VoiceTarget {
  label: string;
  normalizedLabel: string;
  element: HTMLElement;
}

const STORAGE_KEY = "visionnav-blind-mode";
const PERMISSION_GATE_KEY = "visionnav-first-permission-gate-v1";
const WAKE_WINDOW_MS = 16000;
const CONFIDENCE_FLOOR = 0.2;

const PAGE_HINTS: Record<string, string> = {
  "/": "Home screen. Say open demo to choose your start and destination.",
  "/demo": "Route setup screen. Set your start and destination, choose a mode, then start navigation.",
  "/navigate": "Live navigation screen. Follow spoken turn guidance and say open SOS for emergency help.",
  "/arrived": "Arrival screen. You reached your destination. Say navigate again or open SOS.",
  "/sos": "Emergency help screen. Choose call contact, share location, or station help.",
};

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isWakeIntentText(normalized: string): boolean {
  const compact = normalized.replace(/\s+/g, "");
  return (
    /\b(?:hey\s+|ok\s+|hello\s+)?(?:nav|na|nev|nave)\b/.test(normalized) ||
    /\b(?:hey\s+|ok\s+|hello\s+)now\b/.test(normalized) ||
    /\bnav\b/.test(normalized) ||
    normalized.includes("start listening") ||
    normalized.includes("start listing") ||
    compact.includes("startlistening") ||
    compact.includes("startlisting") ||
    compact.includes("startlistning") ||
    compact.includes("statlistening") ||
    compact.includes("statlisting")
  );
}

function isLikelyCommandText(normalized: string): boolean {
  return /(open|home|demo|navigate|navigation|sos|help|repeat|where am i|status|go back|list buttons|read buttons|click|press|tap|voice on|voice off|stop listening|stop commands|start listening|start commands)/.test(normalized);
}

function firstSentence(text: string): string {
  const s = text.split(/[.!?]/)[0]?.trim();
  return s || text;
}

function getInteractiveLabel(element: HTMLElement): string {
  const aria = element.getAttribute("aria-label")?.trim();
  const title = element.getAttribute("title")?.trim();
  const inputValue = element instanceof HTMLInputElement ? element.value?.trim() : "";
  const text = element.textContent?.replace(/\s+/g, " ").trim();
  return aria || title || inputValue || text || "";
}

function isElementActionable(element: HTMLElement): boolean {
  const disabled = element.hasAttribute("disabled") || element.getAttribute("aria-disabled") === "true";
  if (disabled) return false;

  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden" || style.pointerEvents === "none") return false;

  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function collectVoiceTargets(): VoiceTarget[] {
  if (typeof document === "undefined") return [];

  const selector = "button, a[href], [role='button'], input[type='button'], input[type='submit']";
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  const seen = new Set<string>();
  const targets: VoiceTarget[] = [];

  for (const node of nodes) {
    if (!isElementActionable(node)) continue;
    const label = getInteractiveLabel(node);
    if (!label) continue;

    const normalizedLabel = normalize(label);
    if (!normalizedLabel || seen.has(normalizedLabel)) continue;

    seen.add(normalizedLabel);
    targets.push({ label, normalizedLabel, element: node });
  }

  return targets;
}

function findVoiceTarget(query: string, targets: VoiceTarget[]): VoiceTarget | null {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return null;

  const directMatch = targets.find(
    (target) =>
      target.normalizedLabel === normalizedQuery ||
      target.normalizedLabel.includes(normalizedQuery) ||
      normalizedQuery.includes(target.normalizedLabel)
  );
  if (directMatch) return directMatch;

  const queryTokens = normalizedQuery.split(" ").filter((token) => token.length > 1);
  if (!queryTokens.length) return null;

  let bestTarget: VoiceTarget | null = null;
  let bestScore = 0;

  for (const target of targets) {
    const targetTokens = new Set(target.normalizedLabel.split(" "));
    let score = 0;
    for (const token of queryTokens) {
      if (targetTokens.has(token)) score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTarget = target;
    }
  }

  if (!bestTarget) return null;

  const threshold = queryTokens.length === 1 ? 1 : Math.min(2, queryTokens.length);
  return bestScore >= threshold ? bestTarget : null;
}

export default function BlindAssist() {
  const pathname = usePathname();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [blindMode, setBlindMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "0") return false;
    if (saved === "1") return true;
    return true;
  });
  const [assistantOn, setAssistantOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState("Waiting for command...");
  const [statusLine, setStatusLine] = useState("Blind assist ready.");
  const [support, setSupport] = useState({ tts: false, stt: false });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const loopRef = useRef(false);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const lastSpokenRef = useRef("Blind assist ready.");
  const blindModeRef = useRef(true);
  const unmountedRef = useRef(false);
  const autoStartTriedRef = useRef(false);
  const wakeUntilRef = useRef(0);
  const lastUnknownAtRef = useRef(0);
  const controlReadoutRef = useRef({ label: "", at: 0 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const frame = window.requestAnimationFrame(() => {
      setMounted(true);
      setSupport({
        tts: Boolean(window.speechSynthesis),
        stt: Boolean(getSpeechRecognitionCtor()),
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    blindModeRef.current = blindMode;
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, blindMode ? "1" : "0");
    }
  }, [blindMode]);

  const loadVoice = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;

    voiceRef.current =
      voices.find((v) => v.lang.startsWith("en-IN")) ||
      voices.find((v) => v.lang.startsWith("en-GB")) ||
      voices.find((v) => v.lang.startsWith("en")) ||
      voices[0] ||
      null;
  }, []);

  useEffect(() => {
    if (!support.tts || typeof window === "undefined") return;
    loadVoice();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoice);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoice);
  }, [loadVoice, support.tts]);

  const speak = useCallback((text: string, force = false) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    if (!force && !blindModeRef.current) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voiceRef.current;
    utterance.lang = voiceRef.current?.lang || "en-US";
    utterance.rate = 0.92;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);

    lastSpokenRef.current = text;
    setStatusLine(firstSentence(text));
  }, []);

  const stopAssistant = useCallback((announce = true) => {
    loopRef.current = false;
    wakeUntilRef.current = 0;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setAssistantOn(false);
    setListening(false);

    if (announce) speak("Voice command listening stopped.");
  }, [speak]);

  const describePage = useCallback(() => {
    return PAGE_HINTS[pathname] || "Screen loaded. Say help for voice commands.";
  }, [pathname]);

  const navigateWithVoice = useCallback((targetPath: string, targetName: string) => {
    speak(`Opening ${targetName}.`);
    window.setTimeout(() => {
      if (unmountedRef.current) return;
      router.push(targetPath);
    }, 320);
  }, [router, speak]);

  const activateTargetByLabel = useCallback((spokenLabel: string, announceNotFound = true) => {
    const targets = collectVoiceTargets();
    if (!targets.length) {
      if (announceNotFound) speak("No clickable controls found on this screen.");
      return false;
    }

    const target = findVoiceTarget(spokenLabel, targets);
    if (!target) {
      if (announceNotFound) {
        speak(`I could not find ${spokenLabel}. Say list buttons to hear clickable controls.`);
      }
      return false;
    }

    try {
      target.element.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    } catch {
      // no-op when smooth scroll is unavailable
    }

    try {
      target.element.focus({ preventScroll: true });
    } catch {
      // no-op when focus is unsupported
    }

    const previousOutline = target.element.style.outline;
    const previousOutlineOffset = target.element.style.outlineOffset;
    target.element.style.outline = "3px solid rgba(12,154,176,0.85)";
    target.element.style.outlineOffset = "3px";

    window.setTimeout(() => {
      target.element.style.outline = previousOutline;
      target.element.style.outlineOffset = previousOutlineOffset;
    }, 1200);

    target.element.click();
    setStatusLine(`Activated ${target.label}.`);
    speak(`${target.label} activated.`);
    return true;
  }, [speak]);

  const readClickableTargets = useCallback(() => {
    const targets = collectVoiceTargets();
    if (!targets.length) {
      speak("No clickable controls found on this screen.");
      return;
    }

    const labels = targets.slice(0, 8).map((target) => target.label);
    const remaining = targets.length - labels.length;
    const suffix = remaining > 0 ? ` and ${remaining} more controls` : "";
    speak(`Clickable controls include ${labels.join(", ")}${suffix}. Say click followed by the control name.`);
  }, [speak]);

  const announceControlInteraction = useCallback((eventTarget: EventTarget | null) => {
    if (!blindModeRef.current) return;
    if (!(eventTarget instanceof HTMLElement)) return;

    const interactive = eventTarget.closest(
      "button, a[href], [role='button'], input[type='button'], input[type='submit']"
    ) as HTMLElement | null;
    if (!interactive) return;

    const label = getInteractiveLabel(interactive);
    if (!label) return;

    const now = Date.now();
    if (controlReadoutRef.current.label === label && now - controlReadoutRef.current.at < 1200) return;

    controlReadoutRef.current = { label, at: now };
    setStatusLine(`Focused ${label}.`);
    speak(label);
  }, [speak]);

  const handleCommand = useCallback((raw: string) => {
    const text = normalize(raw);
    const now = Date.now();
    const wakeWordDetected = isWakeIntentText(text);
    const explicitCommandDetected = isLikelyCommandText(text);
    const stopCommand =
      text.includes("stop listening") ||
      text.includes("stop commands") ||
      text === "stop";
    setLastHeard(raw || "No speech detected");

    if (!text) {
      setStatusLine("Waiting for wake word: nav.");
      return;
    }

    if (wakeWordDetected) {
      wakeUntilRef.current = now + WAKE_WINDOW_MS;
      setStatusLine("Wake word detected.");
      speak("Yes, I am listening. Say open demo to set from and destination, or say help for commands.");
      return;
    }

    if (!stopCommand && now > wakeUntilRef.current && !explicitCommandDetected) {
      setStatusLine("Waiting for wake word: nav.");
      return;
    }

    if (!stopCommand) {
      wakeUntilRef.current = now + WAKE_WINDOW_MS;
    }

    if (stopCommand) {
      stopAssistant(true);
      return;
    }

    if (text.includes("list buttons") || text.includes("list controls") || text.includes("what can i click") || text.includes("read buttons")) {
      readClickableTargets();
      return;
    }

    const clickMatch = text.match(/(?:click|press|tap|select|activate|choose)\s+(?:on\s+)?(?:the\s+)?(.+)/);
    if (clickMatch?.[1]) {
      activateTargetByLabel(clickMatch[1], true);
      return;
    }

    if (text.includes("help") || text.includes("commands") || text.includes("what can i say")) {
      speak(
        "You can say: nav to wake me, where am I, repeat, go back, open home, open demo, open navigate, open SOS, click start navigation, list buttons, start listening, stop listening, voice on, or voice off."
      );
      return;
    }

    if (text.includes("repeat") || text.includes("say again")) {
      speak(lastSpokenRef.current || "No previous message yet.");
      return;
    }

    if (text.includes("where am i") || text.includes("status") || text.includes("screen")) {
      speak(describePage());
      return;
    }

    if (text.includes("go back") || text.includes("back")) {
      speak("Going back.");
      window.setTimeout(() => router.back(), 260);
      return;
    }

    if (text.includes("voice on") || text.includes("blind mode on") || text.includes("enable voice")) {
      setBlindMode(true);
      speak("Blind mode enabled.", true);
      return;
    }

    if (text.includes("voice off") || text.includes("blind mode off") || text.includes("disable voice")) {
      speak("Blind mode disabled.", true);
      setBlindMode(false);
      return;
    }

    if (text.includes("start listening") || text.includes("start commands")) {
      if (!assistantOn) {
        speak("Voice command listening is not active yet. Tap start listening.");
      } else {
        speak("Voice command listening is already active.");
      }
      return;
    }

    if (isWakeIntentText(text)) {
      if (!assistantOn) {
        speak("Voice command listening is not active yet. Tap start listening.");
      } else {
        speak("Voice command listening is already active.");
      }
      return;
    }

    if (text.includes("open home") || text === "home" || text.includes("go home")) {
      navigateWithVoice("/", "home");
      return;
    }

    if (text.includes("open demo") || text.includes("start demo") || text.includes("setup route")) {
      navigateWithVoice("/demo", "demo");
      return;
    }

    if (text.includes("open navigate") || text.includes("open navigation") || text.includes("start navigation")) {
      navigateWithVoice("/navigate", "navigation");
      return;
    }

    if (text.includes("open sos") || text.includes("emergency") || text === "sos") {
      navigateWithVoice("/sos", "SOS");
      return;
    }

    if (text.includes("open arrived") || text.includes("arrived")) {
      navigateWithVoice("/arrived", "arrival");
      return;
    }

    if (activateTargetByLabel(text, false)) return;

    if (now - lastUnknownAtRef.current > 4500) {
      lastUnknownAtRef.current = now;
      speak("Command not recognized. Say help to hear available commands, or say list buttons.");
    } else {
      setStatusLine("Listening for wake and commands.");
    }
  }, [activateTargetByLabel, assistantOn, describePage, navigateWithVoice, readClickableTargets, router, speak, stopAssistant]);

  const startAssistant = useCallback(() => {
    const SR = getSpeechRecognitionCtor();
    if (!SR) {
      setStatusLine("Voice recognition not supported in this browser.");
      speak("Voice recognition is not supported in this browser.", true);
      return;
    }

    if (loopRef.current) return;
    loopRef.current = true;
    setAssistantOn(true);
    setStatusLine("Voice command listening enabled.");

    if (blindModeRef.current) {
      speak("Voice commands enabled. Say help for available commands.");
    }

    const listenOnce = () => {
      if (!loopRef.current) return;

      const recognition = new SR();
      recognitionRef.current = recognition;
      recognition.lang = "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => setListening(true);
      recognition.onerror = () => {
        setListening(false);
        setStatusLine("Microphone unavailable. Check browser permission.");
      };
      recognition.onresult = (event) => {
        const heardAlt = event.results[0]?.[0];
        if (!heardAlt?.transcript) return;
        const heard = heardAlt.transcript;
        setLastHeard(heard);
        const normalizedHeard = normalize(heard);
        if (
          typeof heardAlt.confidence === "number" &&
          heardAlt.confidence > 0 &&
          heardAlt.confidence < CONFIDENCE_FLOOR &&
          !isWakeIntentText(normalizedHeard) &&
          !isLikelyCommandText(normalizedHeard)
        ) {
          setStatusLine("Ignoring low confidence background voice.");
          return;
        }
        handleCommand(heard);
      };
      recognition.onend = () => {
        setListening(false);
        if (!loopRef.current) return;

        const restart = () => {
          if (!loopRef.current) return;
          if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
            window.setTimeout(restart, 350);
            return;
          }
          listenOnce();
        };

        window.setTimeout(restart, 220);
      };

      recognition.start();
    };

    listenOnce();
  }, [handleCommand, speak]);

  useEffect(() => {
    if (
      autoStartTriedRef.current ||
      !mounted ||
      !blindMode ||
      assistantOn ||
      !support.stt ||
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

      if (!shouldTry || unmountedRef.current) return;

      autoStartTriedRef.current = true;
      startAssistant();
    };

    void tryAutoStart();
  }, [assistantOn, blindMode, mounted, startAssistant, support.stt]);

  useEffect(() => {
    if (!blindMode) {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      return;
    }

    const pageHint = describePage();
    const timer = window.setTimeout(() => speak(pageHint), 380);
    return () => window.clearTimeout(timer);
  }, [blindMode, describePage, pathname, speak]);

  useEffect(() => {
    if (!mounted || typeof document === "undefined") return;

    const onFocusIn = (event: FocusEvent) => announceControlInteraction(event.target);
    const onPointerUp = (event: PointerEvent) => announceControlInteraction(event.target);

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("pointerup", onPointerUp);

    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("pointerup", onPointerUp);
    };
  }, [announceControlInteraction, mounted]);

  useEffect(() => {
    return () => {
      unmountedRef.current = true;
      loopRef.current = false;
      recognitionRef.current?.stop();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  if (!mounted) return null;

  return (
    <div className="fixed bottom-2 left-1/2 -translate-x-1/2 sm:translate-x-0 sm:left-auto sm:bottom-4 sm:right-4 z-[70] w-[calc(100vw-1rem)] sm:w-[min(360px,calc(100vw-0.75rem))]">
      <div
        className="depth-card rounded-2xl p-3.5 sm:p-4"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border-mid)",
          boxShadow: "0 18px 38px rgba(18,35,45,0.18)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: "rgba(12,154,176,0.14)", border: "1px solid rgba(12,154,176,0.3)" }}
            >
              <Ear size={16} style={{ color: "var(--cyan)" }} />
            </div>
            <div>
              <p className="text-sm sm:text-xs font-bold tracking-[0.14em]" style={{ color: "var(--cyan)" }}>
                BLIND ASSIST
              </p>
              <p className="text-xs sm:text-[11px]" style={{ color: "var(--muted)" }}>
                Speak + listen support
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ border: "1px solid var(--border-mid)", color: "var(--text-soft)", background: "var(--surface2)" }}
            aria-label={expanded ? "Collapse blind assist panel" : "Expand blind assist panel"}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>

        {expanded && (
          <div className="mt-3 space-y-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !blindMode;
                  setBlindMode(next);
                  if (next) speak("Blind mode enabled.", true);
                  else speak("Blind mode disabled.", true);
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-sm sm:text-xs font-semibold"
                style={{
                  background: blindMode ? "rgba(12,154,176,0.14)" : "rgba(18,35,45,0.08)",
                  color: blindMode ? "var(--cyan)" : "var(--muted)",
                  border: blindMode ? "1px solid rgba(12,154,176,0.33)" : "1px solid var(--border-mid)",
                }}
                aria-pressed={blindMode}
              >
                {blindMode ? <Volume2 size={14} /> : <VolumeX size={14} />}
                {blindMode ? "Voice On" : "Voice Off"}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (assistantOn) stopAssistant(true);
                  else startAssistant();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-sm sm:text-xs font-semibold"
                style={{
                  background: assistantOn ? "rgba(29,154,104,0.14)" : "rgba(18,35,45,0.08)",
                  color: assistantOn ? "var(--green)" : "var(--muted)",
                  border: assistantOn ? "1px solid rgba(29,154,104,0.33)" : "1px solid var(--border-mid)",
                }}
                aria-pressed={assistantOn}
              >
                {assistantOn ? <Mic size={14} className={listening ? "animate-pulse" : ""} /> : <MicOff size={14} />}
                {listening ? "Listening" : assistantOn ? "Stop Listening" : "Start Listening"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => speak("Help. Say where am I, repeat, go back, open home, open demo, open navigate, open SOS, click followed by a button name, list buttons, or stop listening.", true)}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm sm:text-xs font-semibold"
                style={{ background: "rgba(245,158,11,0.11)", color: "var(--orange)", border: "1px solid rgba(245,158,11,0.32)" }}
              >
                <CircleHelp size={14} /> Speak Help
              </button>

              <button
                type="button"
                onClick={readClickableTargets}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm sm:text-xs font-semibold"
                style={{ background: "rgba(29,154,104,0.12)", color: "var(--green)", border: "1px solid rgba(29,154,104,0.34)" }}
              >
                <Ear size={14} /> Read Buttons
              </button>
            </div>

            <div className="rounded-xl px-3 py-2" style={{ background: "var(--surface2)", border: "1px solid var(--border)" }}>
              <p className="text-[11px] font-semibold" style={{ color: "var(--subtle)" }}>
                Heard: <span style={{ color: "var(--text)" }}>{lastHeard}</span>
              </p>
              <p className="text-[11px] font-semibold mt-1" style={{ color: "var(--subtle)" }}>
                Status: <span style={{ color: "var(--text)" }}>{statusLine}</span>
              </p>
              <p className="text-[10px] mt-1.5" style={{ color: "var(--muted)" }}>
                Browser support: {support.tts ? "speech output" : "no speech output"}, {support.stt ? "voice input" : "no voice input"}
              </p>
            </div>

            <p className="text-[10px] leading-relaxed" style={{ color: "var(--muted)" }}>
              Tip: for best results on phone, use Chrome and allow microphone permission.
            </p>
          </div>
        )}

        <div className="sr-only" aria-live="polite">
          {statusLine}
        </div>
      </div>
    </div>
  );
}
