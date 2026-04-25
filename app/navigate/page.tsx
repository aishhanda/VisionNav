"use client";
import { useState, useEffect, useRef, Suspense, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Eye, Mic, AlertTriangle, CheckCircle, ArrowRight,
  Phone, Volume2, Signal, Camera, CameraOff, VolumeX,
  Navigation, MapPin, ChevronDown, ChevronUp, Gauge,
} from "lucide-react";
import type { OsrmStep, MapViewHandle } from "@/components/MapView";

const MapView    = dynamic(() => import("@/components/MapView"),    { ssr: false });
const CameraView = dynamic(() => import("@/components/CameraView"), { ssr: false });

// ── Voice ──────────────────────────────────────────────────────────────────
let selectedVoice: SpeechSynthesisVoice | null = null;
function loadVoices() {
  if (typeof window === "undefined") return;
  const v = window.speechSynthesis.getVoices();
  if (!v.length) return;
  selectedVoice = v.find(x => x.lang.startsWith("en-IN")) || v.find(x => x.lang.startsWith("en-GB")) || v.find(x => x.lang.startsWith("en")) || v[0];
}
function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  loadVoices();
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (selectedVoice) u.voice = selectedVoice;
  u.lang = selectedVoice?.lang || "en-US"; u.rate = 0.88; u.pitch = 1; u.volume = 1;
  setTimeout(() => window.speechSynthesis.speak(u), 80);
}
function playChime(type: "step" | "obstacle" | "arrive") {
  if (typeof window === "undefined") return;
  try {
    const ctx = new AudioContext(); const g = ctx.createGain(); g.connect(ctx.destination);
    const cfg = { step:{freqs:[880,1100],d:0.14,v:0.12}, obstacle:{freqs:[320,240,320],d:0.18,v:0.22}, arrive:{freqs:[880,1100,1320],d:0.20,v:0.18} }[type];
    cfg.freqs.forEach((f,i) => {
      const o = ctx.createOscillator(); o.type="sine"; o.frequency.value=f; o.connect(g);
      const t = ctx.currentTime+i*cfg.d;
      g.gain.setValueAtTime(cfg.v,t); g.gain.exponentialRampToValueAtTime(0.001,t+cfg.d);
      o.start(t); o.stop(t+cfg.d+0.05);
    });
    setTimeout(() => ctx.close(),(cfg.freqs.length*cfg.d+0.4)*1000);
  } catch { /**/ }
}

// ── Geo utils ──────────────────────────────────────────────────────────────
function haversine(lat1:number,lon1:number,lat2:number,lon2:number) {
  const R=6371000,dLat=(lat2-lat1)*Math.PI/180,dLon=(lon2-lon1)*Math.PI/180;
  const a=Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
function bearing(lat1:number,lon1:number,lat2:number,lon2:number) {
  const dLon=(lon2-lon1)*Math.PI/180;
  const y=Math.sin(dLon)*Math.cos(lat2*Math.PI/180);
  const x=Math.cos(lat1*Math.PI/180)*Math.sin(lat2*Math.PI/180)-Math.sin(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.cos(dLon);
  return (Math.atan2(y,x)*180/Math.PI+360)%360;
}
function formatDist(m:number) { return m>=1000?`${(m/1000).toFixed(1)} km`:`${Math.round(m)} m`; }
function formatSpeed(mps:number|null) { if(!mps) return "0"; return Math.round(mps*3.6).toString(); }

type RouteOrigin = { lat: number; lon: number; label: string };

interface SpeechRecognitionResultShape {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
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

type NavigateVoiceCommand =
  | { kind: "repeat" }
  | { kind: "status" }
  | { kind: "show-steps" }
  | { kind: "hide-steps" }
  | { kind: "next" }
  | { kind: "voice-on" }
  | { kind: "voice-off" }
  | { kind: "camera-on" }
  | { kind: "camera-off" }
  | { kind: "sos" }
  | { kind: "help" }
  | { kind: "stop" }
  | { kind: "unknown" };

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

function parseNavigateVoiceCommand(raw: string): NavigateVoiceCommand {
  const text = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return { kind: "unknown" };
  if (text.includes("stop listening") || text.includes("stop voice commands") || text === "stop") return { kind: "stop" };
  if (text.includes("help") || text.includes("commands") || text.includes("what can i say")) return { kind: "help" };
  if (text.includes("repeat") || text.includes("hear again") || text.includes("say again")) return { kind: "repeat" };
  if (text.includes("status") || text.includes("where am i") || text.includes("current status")) return { kind: "status" };
  if (text.includes("show steps") || text.includes("open steps")) return { kind: "show-steps" };
  if (text.includes("hide steps") || text.includes("close steps")) return { kind: "hide-steps" };
  if (text.includes("next step") || text.includes("skip step") || text.includes("go next")) return { kind: "next" };
  if (text.includes("voice on") || text.includes("unmute")) return { kind: "voice-on" };
  if (text.includes("voice off") || text.includes("mute")) return { kind: "voice-off" };
  if (text.includes("camera on")) return { kind: "camera-on" };
  if (text.includes("camera off")) return { kind: "camera-off" };
  if (text.includes("sos") || text.includes("emergency") || text.includes("help me")) return { kind: "sos" };
  return { kind: "unknown" };
}

// ── Page ───────────────────────────────────────────────────────────────────
function NavigateContent() {
  const params = useSearchParams();
  const router = useRouter();

  const requestedFromLat   = parseFloat(params.get("fromLat")   || "28.6328");
  const requestedFromLon   = parseFloat(params.get("fromLon")   || "77.2090");
  const requestedFromLabel = params.get("fromLabel") || "Start";
  const toLat              = parseFloat(params.get("toLat")     || "28.6343");
  const toLon              = parseFloat(params.get("toLon")     || "77.2109");
  const toLabel            = params.get("toLabel")   || "Destination";
  const gpsMode            = params.get("gps") || "manual";
  const cameraMode         = params.get("cam") || "0";
  const handsfreeMode      = params.get("handsfree") !== "0";
  const prefersLiveGps     = gpsMode === "live";
  const prefersCamera      = cameraMode === "1";

  const [steps, setSteps]             = useState<OsrmStep[]>([]);
  const [step,  setStep]              = useState(0);
  const [cameraObs, setCameraObs]     = useState(false);
  const [micPulse, setMicPulse]       = useState(false);
  const [progress, setProgress]       = useState(0);
  const [cameraOn, setCameraOn]       = useState(() => prefersCamera);
  const [voiceOn, setVoiceOn]         = useState(true);
  const [routeLoaded, setRouteLoaded] = useState(false);
  const [unlocked, setUnlocked]       = useState(() => handsfreeMode);
  const [showSteps, setShowSteps]     = useState(false);
  const [commandAssistantOn, setCommandAssistantOn] = useState(false);
  const [commandListening, setCommandListening] = useState(false);
  const [routeFrom, setRouteFrom]     = useState<RouteOrigin | null>(() => {
    if (!prefersLiveGps) {
      return { lat: requestedFromLat, lon: requestedFromLon, label: requestedFromLabel };
    }
    return null;
  });

  // GPS state
  const [gpsAcc,   setGpsAcc]   = useState<number|null>(null);
  const [gpsSpeed, setGpsSpeed] = useState<number|null>(null);
  const [distToNext, setDistToNext] = useState<number|null>(null);
  const [gpsStatus, setGpsStatus] = useState<"waiting"|"ok"|"poor"|"error">("waiting");

  const mapRef     = useRef<MapViewHandle>(null);
  const stepsRef   = useRef<OsrmStep[]>([]);
  const stepRef    = useRef(0);
  const voiceRef   = useRef(true);
  const queueRef   = useRef<string|null>(null);
  const coolRef    = useRef(false);
  const watchRef   = useRef<number|null>(null);
  const arrivedRef = useRef(false);
  const prevPosRef = useRef<{lat:number,lon:number}|null>(null);
  const routeFromRef = useRef<RouteOrigin | null>(routeFrom);
  const commandRecRef = useRef<SpeechRecognitionLike | null>(null);
  const commandLoopRef = useRef(false);

  useEffect(() => { voiceRef.current = voiceOn; }, [voiceOn]);
  useEffect(() => { stepRef.current  = step;    }, [step]);
  useEffect(() => { routeFromRef.current = routeFrom; }, [routeFrom]);

  useEffect(() => {
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
  }, []);

  const unlock = useCallback(() => {
    if (unlocked) return;
    loadVoices();
    const w = new SpeechSynthesisUtterance(" "); w.volume=0; window.speechSynthesis.speak(w);
    try { const c=new AudioContext(); c.resume().then(()=>c.close()); } catch { /**/ }
    setUnlocked(true);
    if (queueRef.current) { const t=queueRef.current; queueRef.current=null; setTimeout(()=>speak(t),300); }
  }, [unlocked]);

  const safeSpeak = useCallback((text:string) => {
    if (!voiceRef.current) return;
    if (!unlocked) { queueRef.current=text; return; }
    speak(text);
  }, [unlocked]);

  const advanceTo = useCallback((next:number) => {
    const total = stepsRef.current.length;
    if (next>=total||arrivedRef.current) return;
    setStep(next);
    setProgress(Math.round((next/(total-1))*100));
    setMicPulse(true);
    setTimeout(()=>setMicPulse(false),1500);
    const isLast = next===total-1;
    playChime(isLast?"arrive":"step");
    safeSpeak(stepsRef.current[next].instruction);
    if (isLast) {
      arrivedRef.current=true;
      setTimeout(()=>router.push(`/arrived?toLabel=${encodeURIComponent(toLabel)}`),2500);
    }
  }, [safeSpeak, router, toLabel]);

  // GPS watch — core of real-time tracking
  useEffect(() => {
    if (!navigator.geolocation) {
      queueMicrotask(() => setGpsStatus("error"));
      return;
    }

    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude:lat, longitude:lon, accuracy:acc, speed } = pos.coords;

        if (prefersLiveGps && !routeFromRef.current) {
          const liveOrigin = { lat, lon, label: "My Live Location" };
          routeFromRef.current = liveOrigin;
          setRouteFrom(liveOrigin);
        }

        // Update GPS UI state
        setGpsAcc(Math.round(acc));
        setGpsSpeed(speed);
        setGpsStatus(acc <= 20 ? "ok" : acc <= 60 ? "poor" : "poor");

        // Compute bearing from last position
        let brng = 0;
        if (prevPosRef.current) {
          brng = bearing(prevPosRef.current.lat, prevPosRef.current.lon, lat, lon);
        }
        prevPosRef.current = { lat, lon };

        // Push to map — always, regardless of accuracy
        mapRef.current?.updateGps(lon, lat, acc, brng, cameraObs);

        // Distance to next step maneuver
        const ns = stepsRef.current[stepRef.current+1];
        if (ns?.coord) {
          const d = haversine(lat, lon, ns.coord[1], ns.coord[0]);
          setDistToNext(Math.round(d));
          // Advance when within 25m (tighter = more accurate)
          if (d < 25) advanceTo(stepRef.current+1);
        } else {
          setDistToNext(null);
        }
      },
      () => {
        setGpsStatus("error");
        if (prefersLiveGps && !routeFromRef.current) {
          const fallbackOrigin = { lat: requestedFromLat, lon: requestedFromLon, label: requestedFromLabel };
          routeFromRef.current = fallbackOrigin;
          setRouteFrom(fallbackOrigin);
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );

    return () => { if (watchRef.current!==null) navigator.geolocation.clearWatch(watchRef.current); };
  }, [advanceTo, cameraObs, prefersLiveGps, requestedFromLat, requestedFromLon, requestedFromLabel]);

  const handleRouteReady = useCallback((osrmSteps:OsrmStep[]) => {
    const filtered = osrmSteps.filter(s=>s.instruction);
    stepsRef.current = filtered;
    setSteps(filtered);
    setRouteLoaded(true);
    safeSpeak(filtered[0]?.instruction || `Navigating to ${toLabel}`);
  }, [toLabel, safeSpeak]);

  useEffect(() => {
    if (cameraObs && !coolRef.current) {
      playChime("obstacle"); safeSpeak("Warning! Obstacle detected. Please stop.");
      coolRef.current=true; setTimeout(()=>{coolRef.current=false;},5000);
    }
  }, [cameraObs, safeSpeak]);

  const handleCameraObs = useCallback((v:boolean)=>setCameraObs(v),[]);

  const replayCurrentInstruction = useCallback(() => {
    const text = stepsRef.current[stepRef.current]?.instruction;
    if (!text) return;

    if (!voiceRef.current) {
      voiceRef.current = true;
      setVoiceOn(true);
    }

    // Queue/speak the current step text, then unlock autoplay if needed.
    safeSpeak(text);
    unlock();
    playChime("step");
    setMicPulse(true);
    setTimeout(() => setMicPulse(false), 1200);
  }, [safeSpeak, unlock]);

  const announceStatus = useCallback(() => {
    const currentText = stepsRef.current[stepRef.current]?.instruction || "Route is loading";
    const distanceText = distToNext !== null ? formatDist(distToNext) : "unknown";
    const gpsText = gpsStatus === "error" ? "No GPS" : gpsStatus === "waiting" ? "GPS waiting" : `GPS accuracy ${gpsAcc || 0} meters`;
    const voiceText = voiceRef.current ? "voice is on" : "voice is off";
    safeSpeak(`Status update. ${gpsText}. Distance to next step ${distanceText}. Current instruction: ${currentText}. ${voiceText}.`);
  }, [distToNext, gpsAcc, gpsStatus, safeSpeak]);

  const stopCommandAssistant = useCallback((announce = true) => {
    commandLoopRef.current = false;
    commandRecRef.current?.stop();
    commandRecRef.current = null;
    setCommandAssistantOn(false);
    setCommandListening(false);
    if (announce) safeSpeak("Voice commands stopped.");
  }, [safeSpeak]);

  const handleNavigateCommand = useCallback((spoken: string) => {
    const command = parseNavigateVoiceCommand(spoken);

    if (command.kind === "help") {
      safeSpeak("You can say repeat instruction, status, show steps, hide steps, next step, voice on, voice off, camera on, camera off, open SOS, or stop listening.");
      return;
    }

    if (command.kind === "stop") {
      stopCommandAssistant(true);
      return;
    }

    if (command.kind === "repeat") {
      replayCurrentInstruction();
      return;
    }

    if (command.kind === "status") {
      announceStatus();
      return;
    }

    if (command.kind === "show-steps") {
      setShowSteps(true);
      safeSpeak("Step list opened.");
      return;
    }

    if (command.kind === "hide-steps") {
      setShowSteps(false);
      safeSpeak("Step list hidden.");
      return;
    }

    if (command.kind === "next") {
      const next = stepRef.current + 1;
      if (next < stepsRef.current.length) {
        advanceTo(next);
      } else {
        safeSpeak("You are already on the last step.");
      }
      return;
    }

    if (command.kind === "voice-on") {
      if (!voiceRef.current) {
        voiceRef.current = true;
        setVoiceOn(true);
        safeSpeak("Voice guidance turned on.");
      } else {
        safeSpeak("Voice guidance is already on.");
      }
      return;
    }

    if (command.kind === "voice-off") {
      if (voiceRef.current) {
        speak("Voice guidance turned off.");
        voiceRef.current = false;
        setVoiceOn(false);
      }
      return;
    }

    if (command.kind === "camera-on") {
      setCameraOn(true);
      safeSpeak("Camera turned on.");
      return;
    }

    if (command.kind === "camera-off") {
      setCameraOn(false);
      safeSpeak("Camera turned off.");
      return;
    }

    if (command.kind === "sos") {
      safeSpeak("Opening emergency screen.");
      setTimeout(() => router.push("/sos"), 500);
      return;
    }

    safeSpeak("Command not recognized. Say help for available commands.");
  }, [advanceTo, announceStatus, replayCurrentInstruction, router, safeSpeak, stopCommandAssistant]);

  const startCommandAssistant = useCallback(() => {
    const SR = getSpeechRecognitionCtor();
    if (!SR) {
      safeSpeak("Voice commands are not supported in this browser.");
      return;
    }

    if (commandLoopRef.current) return;
    commandLoopRef.current = true;
    setCommandAssistantOn(true);
    unlock();
    safeSpeak("Voice commands enabled. Say help for command list.");

    const listenOnce = () => {
      if (!commandLoopRef.current) return;
      const rec = new SR();
      commandRecRef.current = rec;
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      rec.onstart = () => setCommandListening(true);
      rec.onerror = () => setCommandListening(false);
      rec.onresult = (event) => {
        const spoken = event.results[0][0].transcript;
        handleNavigateCommand(spoken);
      };
      rec.onend = () => {
        setCommandListening(false);
        if (commandLoopRef.current) window.setTimeout(listenOnce, 260);
      };
      rec.start();
    };

    listenOnce();
  }, [handleNavigateCommand, safeSpeak, unlock]);

  useEffect(() => {
    if (!routeLoaded) return;
    safeSpeak("Navigation ready. You can enable voice commands and say help to control navigation hands free.");
  }, [routeLoaded, safeSpeak]);

  useEffect(() => {
    return () => {
      commandLoopRef.current = false;
      commandRecRef.current?.stop();
    };
  }, []);

  const cur   = steps[step];
  const nxt   = steps[step+1];
  const total = steps.length||1;

  const gpsColor = gpsStatus==="ok" ? "var(--green)" : gpsStatus==="poor" ? "var(--orange)" : gpsStatus==="error" ? "var(--red)" : "#F59E0B";
  const gpsLabel = gpsStatus==="ok" ? `±${gpsAcc}m` : gpsStatus==="poor" ? `±${gpsAcc}m` : gpsStatus==="error" ? "No GPS" : "GPS...";
  const fromLabel = routeFrom?.label || (prefersLiveGps ? "Locating GPS..." : requestedFromLabel);

  return (
    <main className="surface-grid min-h-screen flex flex-col" style={{ background: "var(--bg)" }}>

      {/* Top bar */}
      <div className="depth-card flex items-center justify-between gap-2 px-3 sm:px-4 py-3 glass border-b" style={{ borderColor: "var(--border-mid)" }}>
        <Link href="/" className="flex items-center gap-1.5 sm:gap-2 font-bold text-xs sm:text-sm hover:opacity-70 transition-opacity" style={{ color: "var(--text)" }}>
          <Eye size={15} style={{ color: "var(--rose)" }} />
          <span className="hidden sm:inline">VisionNav AI</span>
          <span className="inline sm:hidden">VisionNav</span>
        </Link>
        <div className="flex items-center gap-1 text-[11px] sm:text-xs font-semibold" style={{ color: "var(--text-soft)" }}>
          <Signal size={12} />
          <span className="truncate max-w-[88px] sm:max-w-[120px]">→ {toLabel}</span>
        </div>
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button onClick={()=>{unlock();setVoiceOn(v=>{if(v)window.speechSynthesis?.cancel();return !v;});}}
            className="p-1.5 rounded-full" style={{background:voiceOn?"rgba(255,109,59,0.18)":"rgba(18,35,45,0.08)"}}>
            {voiceOn?<Volume2 size={14} style={{color:"var(--rose)"}}/>:<VolumeX size={14} style={{color:"var(--subtle)"}}/>}
          </button>
          <button
            onClick={() => {
              if (commandAssistantOn) stopCommandAssistant(true);
              else startCommandAssistant();
            }}
            className="p-1.5 rounded-full"
            style={{ background: commandAssistantOn ? "rgba(6,182,212,0.18)" : "rgba(18,35,45,0.08)" }}
            aria-label="Toggle voice commands"
          >
            <Mic
              size={14}
              className={commandListening ? "animate-pulse" : ""}
              style={{ color: commandAssistantOn ? "var(--cyan)" : "var(--subtle)" }}
            />
          </button>
          <button onClick={()=>setCameraOn(c=>!c)}
            className="p-1.5 rounded-full" style={{background:cameraOn?"rgba(12,154,176,0.18)":"rgba(18,35,45,0.08)"}}>
            {cameraOn?<Camera size={14} style={{color:"var(--cyan)"}}/>:<CameraOff size={14} style={{color:"var(--subtle)"}}/>}
          </button>
          <Link href="/sos" className="depth-card px-2.5 py-1 rounded-full text-xs font-bold"
            style={{background:"rgba(217,74,59,0.15)",color:"var(--red)",border:"1px solid rgba(217,74,59,0.35)"}}>
            SOS
          </Link>
        </div>
      </div>

      {/* Progress */}
      <div className="h-1 w-full" style={{background:"rgba(255,255,255,0.08)"}}>
        <motion.div className="h-full" style={{background:"var(--rose)"}} animate={{width:`${progress}%`}} transition={{duration:0.6}}/>
      </div>

      {/* Unlock banner */}
      <AnimatePresence>
        {!unlocked && (
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="px-4 pt-2">
            <button onClick={unlock}
              className="depth-card w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-sm"
              style={{background:"rgba(232,145,154,0.15)",border:"1.5px solid rgba(232,145,154,0.45)",color:"var(--rose)"}}>
              <Volume2 size={14} className="animate-pulse"/> Tap to enable voice guidance
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex flex-col px-3 sm:px-4 py-2 gap-2 overflow-y-auto">

        {/* Route bar */}
        <div className="depth-card flex items-center gap-2 glass rounded-xl px-3 py-2">
          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{background:"#06B6D4"}}/>
          <span className="text-xs font-semibold truncate flex-1" style={{ color: "var(--text-soft)" }}>{fromLabel}</span>
          <ArrowRight size={10} style={{color:"var(--subtle)"}}/>
          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{background:"#10B981"}}/>
          <span className="text-xs font-semibold truncate flex-1" style={{ color: "var(--text-soft)" }}>{toLabel}</span>
          <div className="flex items-center gap-1 ml-1 flex-shrink-0">
            <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{background:gpsColor}}/>
            <span className="text-xs font-bold" style={{color:gpsColor}}>{gpsLabel}</span>
          </div>
        </div>

        {/* Map */}
        <div className="depth-card relative w-full h-[160px] sm:h-[180px] rounded-2xl overflow-hidden flex-shrink-0"
          style={{border:"1px solid rgba(12,154,176,0.3)",boxShadow:"0 10px 30px rgba(18,35,45,0.12)"}}>
          {routeFrom && (
            <MapView ref={mapRef}
              fromLat={routeFrom.lat} fromLon={routeFrom.lon} fromLabel={routeFrom.label}
              toLat={toLat} toLon={toLon} toLabel={toLabel}
              onRouteReady={handleRouteReady}
            />
          )}
          <AnimatePresence>
            {cameraOn && (
              <motion.div initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:0.8}}
                className="absolute bottom-2 right-2 rounded-lg overflow-hidden"
                style={{width:90,height:66,zIndex:20,border:cameraObs?"2px solid rgba(239,68,68,0.8)":"2px solid rgba(6,182,212,0.5)"}}>
                <CameraView active={cameraOn} onObstacleDetected={handleCameraObs}/>
                {cameraObs&&<div className="absolute inset-0 pointer-events-none animate-pulse" style={{background:"rgba(239,68,68,0.15)"}}/>}
              </motion.div>
            )}
          </AnimatePresence>
          {!routeFrom&&(
            <div className="absolute inset-0 flex items-center justify-center" style={{background:"rgba(255,250,241,0.78)"}}>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin"/>
                <p className="text-xs font-semibold" style={{color:"var(--cyan)"}}>Acquiring live GPS lock...</p>
              </div>
            </div>
          )}
          {routeFrom && !routeLoaded&&(
            <div className="absolute inset-0 flex items-center justify-center" style={{background:"rgba(255,250,241,0.78)"}}>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin"/>
                <p className="text-xs font-semibold" style={{color:"var(--cyan)"}}>Fetching route...</p>
              </div>
            </div>
          )}
        </div>

        {/* Live stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 flex-shrink-0">
          <div className="depth-card flex-1 glass rounded-xl px-3 py-2 flex items-center gap-2">
            <Gauge size={13} style={{color:"var(--cyan)",flexShrink:0}}/>
            <div>
              <p className="text-xs font-bold" style={{ color: "var(--text)" }}>{formatSpeed(gpsSpeed)} <span className="text-xs font-normal" style={{color:"var(--muted)"}}>km/h</span></p>
              <p className="text-xs" style={{color:"var(--muted)"}}>Speed</p>
            </div>
          </div>
          <div className="depth-card flex-1 glass rounded-xl px-3 py-2 flex items-center gap-2">
            <Navigation size={13} style={{color:"var(--orange)",flexShrink:0}}/>
            <div>
              <p className="text-xs font-bold" style={{ color: "var(--text)" }}>{distToNext!==null?formatDist(distToNext):"—"}</p>
              <p className="text-xs" style={{color:"var(--muted)"}}>To next turn</p>
            </div>
          </div>
          <div className="depth-card col-span-2 sm:col-span-1 flex-1 glass rounded-xl px-3 py-2 flex items-center gap-2">
            <Signal size={13} style={{color:gpsColor,flexShrink:0}}/>
            <div>
              <p className="text-xs font-bold" style={{color:gpsColor}}>{gpsLabel}</p>
              <p className="text-xs" style={{color:"var(--muted)"}}>Accuracy</p>
            </div>
          </div>
        </div>

        {/* Current instruction */}
        <AnimatePresence mode="wait">
          <motion.div key={step}
            initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}}
            className="depth-card glass rounded-2xl px-4 py-3 flex-shrink-0"
            style={{border:cameraObs?"1px solid rgba(239,68,68,0.4)":"1px solid rgba(12,154,176,0.3)"}}>

            <AnimatePresence>
              {cameraObs&&(
                <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}} exit={{opacity:0,height:0}}
                  className="flex items-center gap-2 mb-2 px-3 py-1.5 rounded-xl" style={{background:"rgba(239,68,68,0.2)"}}>
                  <AlertTriangle size={12} style={{color:"var(--red)"}} className="animate-pulse flex-shrink-0"/>
                  <p className="text-xs font-bold" style={{color:"var(--red)"}}>Camera: Obstacle — Stop!</p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{background:"rgba(12,154,176,0.14)"}}>
                <Navigation size={16} style={{color:"var(--cyan)"}}/>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <motion.div animate={micPulse?{scale:[1,1.3,1]}:{}} transition={{duration:0.4}}>
                    <Mic size={11} style={{color:voiceOn?"var(--cyan)":"#475569"}}/>
                  </motion.div>
                  <span className="text-xs font-bold" style={{color:"var(--cyan)"}}>STEP {step+1}/{total}</span>
                  {cur?.distance>0&&(
                    <span className="text-xs px-1.5 py-0.5 rounded-full" style={{background:"rgba(6,182,212,0.15)",color:"var(--cyan)"}}>
                      {formatDist(cur.distance)}
                    </span>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={replayCurrentInstruction}
                      disabled={!cur?.instruction}
                      className="text-xs font-semibold px-2 py-1 rounded-lg inline-flex items-center gap-1 transition-opacity disabled:opacity-40"
                      style={{ background: "rgba(12,154,176,0.12)", color: "var(--cyan)", border: "1px solid rgba(12,154,176,0.25)" }}
                    >
                      <Volume2 size={11} /> Hear
                    </button>
                    <div className="flex items-end gap-0.5 h-3">
                      {[2,4,6,4,2].map((h,i)=>(
                        <motion.div key={i} className="w-0.5 rounded-full"
                          style={{background:voiceOn?"var(--cyan)":"#475569"}}
                          animate={micPulse&&voiceOn?{height:[h,h*2.5,h]}:{height:h}}
                          transition={{duration:0.4,delay:i*0.06}}/>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="font-semibold text-sm leading-snug" style={{ color: "var(--text)" }}>
                  {cur?.instruction||"Calculating route..."}
                </p>
              </div>
            </div>

            {nxt&&(
              <div className="mt-2 pt-2 flex items-center gap-2" style={{borderTop:"1px solid var(--border)"}}>
                <ArrowRight size={10} style={{color:"var(--muted)"}}/>
                <p className="text-xs truncate" style={{color:"var(--muted)"}}>Next: {nxt.instruction}</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* All steps */}
        {steps.length>0&&(
          <div className="flex-shrink-0">
            <button onClick={()=>setShowSteps(s=>!s)}
              className="depth-card w-full flex items-center justify-between px-4 py-2.5 rounded-xl glass"
              style={{border:"1px solid var(--border)"}}>
              <div className="flex items-center gap-2">
                <MapPin size={12} style={{color:"var(--cyan)"}}/>
                <span className="text-xs font-bold" style={{color:"var(--cyan)"}}>All Steps ({steps.length})</span>
              </div>
              {showSteps?<ChevronUp size={13} style={{color:"var(--muted)"}}/>:<ChevronDown size={13} style={{color:"var(--muted)"}}/>}
            </button>
            <AnimatePresence>
              {showSteps&&(
                <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}} exit={{opacity:0,height:0}} className="overflow-hidden">
                  <div className="depth-card mt-1 rounded-2xl overflow-hidden glass" style={{maxHeight:180,overflowY:"auto",border:"1px solid var(--border)"}}>
                    {steps.map((s,i)=>(
                      <div key={i} className="flex items-start gap-3 px-4 py-2.5 border-b"
                        style={{borderColor:"var(--border)",background:i===step?"rgba(12,154,176,0.1)":"transparent"}}>
                        <div className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center mt-0.5"
                          style={{background:i<step?"var(--green)":i===step?"var(--cyan)":"rgba(18,35,45,0.12)"}}>
                          {i<step
                            ?<CheckCircle size={10} className="text-white"/>
                            :<span style={{fontSize:8,fontWeight:700,color:i===step?"white":"var(--text)"}}>{i+1}</span>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs leading-snug"
                            style={{color:i===step?"var(--text)":i<step?"var(--text-soft)":"var(--muted)",fontWeight:i===step?600:400}}>
                            {s.instruction}
                          </p>
                          {s.distance>0&&<p className="text-xs mt-0.5" style={{color:"var(--muted)"}}>{formatDist(s.distance)}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Status row */}
        <div className="flex gap-3 flex-shrink-0">
          <div className="depth-card flex-1 rounded-xl p-2.5 text-center glass">
            {cameraObs?<AlertTriangle size={14} style={{color:"var(--red)"}} className="mx-auto mb-1"/>
              :<CheckCircle size={14} style={{color:"var(--green)"}} className="mx-auto mb-1"/>}
            <p className="text-xs font-bold" style={{color:cameraObs?"var(--red)":"var(--green)"}}>
              {cameraObs?"OBSTACLE":"CLEAR"}
            </p>
          </div>
          <div className="depth-card flex-1 rounded-xl p-2.5 text-center glass">
            <Volume2 size={14} style={{color:voiceOn?"var(--cyan)":"#475569"}} className="mx-auto mb-1"/>
            <p className="text-xs font-bold" style={{color:voiceOn?"var(--cyan)":"#475569"}}>VOICE</p>
            <p className="text-xs font-bold" style={{color:voiceOn?"var(--green)":"#475569"}}>{voiceOn?"ON":"OFF"}</p>
            <p className="text-xs font-bold" style={{color:commandAssistantOn?"var(--cyan)":"#475569"}}>
              CMD {commandAssistantOn ? "ON" : "OFF"}
            </p>
          </div>
          <div className="depth-card flex-1 rounded-xl p-2.5 text-center glass">
            <Camera size={14} style={{color:cameraOn?"var(--cyan)":"#475569"}} className="mx-auto mb-1"/>
            <p className="text-xs font-bold" style={{color:cameraOn?"var(--cyan)":"#475569"}}>CAM</p>
            <p className="text-xs font-bold" style={{color:cameraOn?"var(--green)":"#475569"}}>{cameraOn?"ON":"OFF"}</p>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="depth-card px-3 sm:px-4 py-3 glass border-t flex items-center justify-between flex-shrink-0" style={{ borderColor: "var(--border-mid)" }}>
        <Link href="/demo" className="text-xs font-medium" style={{color:"var(--muted)"}}>← Restart</Link>
        <div className="flex items-center gap-1.5 text-xs" style={{color:"var(--muted)"}}>
          <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{background:"var(--green)"}}/>
          Live Navigation
        </div>
        <Link href="/sos" className="flex items-center gap-1 text-xs font-semibold" style={{color:"var(--red)"}}>
          <Phone size={12}/> Help
        </Link>
      </div>
    </main>
  );
}

export default function NavigatePage() {
  return <Suspense><NavigateContent/></Suspense>;
}
