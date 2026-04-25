"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, MapPin, Mic, ShieldAlert, XCircle } from "lucide-react";

type AccessState = "idle" | "requesting" | "granted" | "denied" | "unsupported" | "unavailable";

const STORAGE_KEY = "visionnav-first-permission-gate-v1";

function stateLabel(state: AccessState): string {
  if (state === "granted") return "Allowed";
  if (state === "denied") return "Blocked";
  if (state === "requesting") return "Requesting";
  if (state === "unsupported") return "Not supported";
  if (state === "unavailable") return "Unavailable";
  return "Not asked";
}

function stateColor(state: AccessState): string {
  if (state === "granted") return "var(--green)";
  if (state === "denied") return "var(--red)";
  if (state === "requesting") return "var(--cyan)";
  if (state === "unsupported") return "var(--subtle)";
  if (state === "unavailable") return "var(--orange)";
  return "var(--muted)";
}

function announce(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const message = new SpeechSynthesisUtterance(text);
  message.lang = "en-IN";
  message.rate = 0.95;
  window.speechSynthesis.speak(message);
}

async function readPermission(name: "geolocation" | "camera" | "microphone"): Promise<AccessState> {
  if (typeof window === "undefined" || !navigator.permissions?.query) return "idle";
  try {
    const result = await navigator.permissions.query({ name: name as PermissionName });
    if (result.state === "granted") return "granted";
    if (result.state === "denied") return "denied";
    return "idle";
  } catch {
    return "idle";
  }
}

export default function PermissionGate() {
  const [open, setOpen] = useState(false);
  const [locationState, setLocationState] = useState<AccessState>("idle");
  const [cameraState, setCameraState] = useState<AccessState>("idle");
  const [micState, setMicState] = useState<AccessState>("idle");
  const [busyAll, setBusyAll] = useState(false);
  const [secureContext, setSecureContext] = useState(true);
  const [originHint, setOriginHint] = useState("");
  const spokenOnceRef = useRef(false);

  const needsHttps = !secureContext;

  const refreshPermissionStatus = useCallback(async () => {
    const [geo, cam, mic] = await Promise.all([
      readPermission("geolocation"),
      readPermission("camera"),
      readPermission("microphone"),
    ]);

    setLocationState(geo);
    setCameraState(cam);
    setMicState(mic);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const frame = window.requestAnimationFrame(() => {
      const seen = localStorage.getItem(STORAGE_KEY) === "done";
      setSecureContext(window.isSecureContext);
      setOriginHint(window.location.origin);
      setOpen(!seen);
      void refreshPermissionStatus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [refreshPermissionStatus]);

  useEffect(() => {
    if (!open || spokenOnceRef.current) return;
    spokenOnceRef.current = true;
    if (needsHttps) {
      announce("Your phone browser needs HTTPS to allow camera, microphone, and location on this IP address.");
      return;
    }
    announce("Please allow location, camera, and microphone for best blind navigation support.");
  }, [needsHttps, open]);

  const finish = useCallback((remember = true) => {
    setOpen(false);
    if (remember && typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, "done");
    }
  }, []);

  const requestLocation = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setLocationState("unsupported");
      return;
    }

    if (!window.isSecureContext) {
      setLocationState("denied");
      announce("Location permission needs HTTPS on mobile when opening by IP address.");
      return;
    }

    setLocationState("requesting");

    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => {
          setLocationState("granted");
          resolve();
        },
        async (error) => {
          // Geolocation can fail even when permission is granted (for example, timeout indoors).
          const latest = await readPermission("geolocation");

          if (latest === "denied") {
            setLocationState("denied");
            announce("Location is blocked in browser settings. Allow it for this site, then try again.");
          } else if (latest === "granted") {
            setLocationState("granted");
          } else if (error.code === 2 || error.code === 3) {
            setLocationState("unavailable");
            announce("Could not get GPS signal. Turn on phone location and retry.");
          } else {
            setLocationState("unavailable");
          }

          resolve();
        },
        { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 }
      );
    });
  }, []);

  const requestMic = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicState("unsupported");
      return;
    }

    if (!window.isSecureContext) {
      setMicState("denied");
      announce("Microphone permission needs HTTPS on mobile when opening by IP address.");
      return;
    }

    setMicState("requesting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      stream.getTracks().forEach((track) => track.stop());
      setMicState("granted");
    } catch (error) {
      const latest = await readPermission("microphone");
      const domError = error instanceof DOMException ? error : null;

      if (latest === "denied") {
        setMicState("denied");
        announce("Microphone is blocked in browser settings. Allow it for this site, then try again.");
      } else if (domError?.name === "NotFoundError" || domError?.name === "OverconstrainedError") {
        setMicState("unsupported");
      } else {
        setMicState("unavailable");
      }
    }
  }, []);

  const requestCamera = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraState("unsupported");
      return;
    }

    if (!window.isSecureContext) {
      setCameraState("denied");
      announce("Camera permission needs HTTPS on mobile when opening by IP address.");
      return;
    }

    setCameraState("requesting");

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
      setCameraState("granted");
    } catch (error) {
      const latest = await readPermission("camera");
      const domError = error instanceof DOMException ? error : null;

      if (latest === "denied") {
        setCameraState("denied");
        announce("Camera is blocked in browser settings. Allow it for this site, then try again.");
      } else if (domError?.name === "NotFoundError" || domError?.name === "OverconstrainedError") {
        setCameraState("unsupported");
      } else {
        setCameraState("unavailable");
      }
    }
  }, []);

  const requestAll = useCallback(async () => {
    setBusyAll(true);

    const locationPromise = requestLocation();
    const mediaPromise = (async () => {
      if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setMicState("unsupported");
        setCameraState("unsupported");
        return;
      }

      if (!window.isSecureContext) {
        setMicState("denied");
        setCameraState("denied");
        announce("Microphone and camera permissions need HTTPS on mobile when opening by IP address.");
        return;
      }

      setMicState("requesting");
      setCameraState("requesting");

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: { ideal: "environment" } },
        });
        stream.getTracks().forEach((track) => track.stop());
        setMicState("granted");
        setCameraState("granted");
      } catch {
        await requestMic();
        await requestCamera();
      }
    })();

    await Promise.all([locationPromise, mediaPromise]);
    setBusyAll(false);
  }, [requestCamera, requestLocation, requestMic]);

  const allGood = useMemo(() => {
    const ok = (state: AccessState) => state === "granted" || state === "unsupported";
    return ok(locationState) && ok(cameraState) && ok(micState);
  }, [cameraState, locationState, micState]);

  useEffect(() => {
    if (!open || !allGood || typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      finish(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [allGood, finish, open]);

  const blockedAny = locationState === "denied" || cameraState === "denied" || micState === "denied";

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-2 sm:p-6"
      style={{ background: "rgba(15,23,42,0.56)", backdropFilter: "blur(3px)" }}>
      <div className="w-full max-w-md rounded-3xl p-5 sm:p-6"
        style={{ background: "var(--surface)", border: "1px solid var(--border-mid)", boxShadow: "0 22px 44px rgba(18,35,45,0.3)" }}>
        <div className="flex items-start gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center"
            style={{ background: "rgba(12,154,176,0.14)", border: "1px solid rgba(12,154,176,0.35)" }}>
            <ShieldAlert size={21} style={{ color: "var(--cyan)" }} />
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.18em]" style={{ color: "var(--cyan)" }}>FIRST SETUP</p>
            <h2 className="text-xl font-bold mt-1" style={{ color: "var(--text)" }}>Phone accessibility setup</h2>
            <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
              For blind navigation, allow location, camera, and microphone.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 mb-4">
          {needsHttps && (
            <div className="rounded-2xl px-3 py-2.5"
              style={{ background: "rgba(220,38,38,0.11)", border: "1px solid rgba(220,38,38,0.35)", color: "var(--red)" }}>
              <div className="flex items-center gap-2">
                <ShieldAlert size={16} />
                <p className="text-xs font-semibold">
                  Browser blocked permissions on this URL because it is not secure.
                </p>
              </div>
              <p className="text-[11px] mt-1.5" style={{ color: "var(--text-soft)" }}>
                Current URL: {originHint || "http://<phone-ip>:3000"}
              </p>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-soft)" }}>
                For full camera, mic, and GPS access on phone, open the app using HTTPS.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => void requestLocation()}
            className="w-full flex items-center justify-between rounded-2xl px-4 py-3.5"
            style={{ background: "rgba(12,154,176,0.08)", border: "1px solid rgba(12,154,176,0.25)" }}
          >
            <span className="flex items-center gap-2 font-semibold" style={{ color: "var(--text)" }}>
              <MapPin size={17} style={{ color: "var(--cyan)" }} /> Location
            </span>
            <span className="text-xs font-bold" style={{ color: stateColor(locationState) }}>{stateLabel(locationState)}</span>
          </button>

          <button
            type="button"
            onClick={() => void requestCamera()}
            className="w-full flex items-center justify-between rounded-2xl px-4 py-3.5"
            style={{ background: "rgba(29,154,104,0.08)", border: "1px solid rgba(29,154,104,0.25)" }}
          >
            <span className="flex items-center gap-2 font-semibold" style={{ color: "var(--text)" }}>
              <Camera size={17} style={{ color: "var(--green)" }} /> Camera
            </span>
            <span className="text-xs font-bold" style={{ color: stateColor(cameraState) }}>{stateLabel(cameraState)}</span>
          </button>

          <button
            type="button"
            onClick={() => void requestMic()}
            className="w-full flex items-center justify-between rounded-2xl px-4 py-3.5"
            style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)" }}
          >
            <span className="flex items-center gap-2 font-semibold" style={{ color: "var(--text)" }}>
              <Mic size={17} style={{ color: "var(--orange)" }} /> Microphone
            </span>
            <span className="text-xs font-bold" style={{ color: stateColor(micState) }}>{stateLabel(micState)}</span>
          </button>
        </div>

        {allGood ? (
          <div className="rounded-2xl px-3 py-2.5 mb-4 flex items-center gap-2"
            style={{ background: "rgba(29,154,104,0.12)", border: "1px solid rgba(29,154,104,0.35)", color: "var(--green)" }}>
            <CheckCircle2 size={16} />
            <p className="text-xs font-semibold">Great. Required permissions are ready.</p>
          </div>
        ) : blockedAny ? (
          <div className="rounded-2xl px-3 py-2.5 mb-4 flex items-center gap-2"
            style={{ background: "rgba(220,38,38,0.11)", border: "1px solid rgba(220,38,38,0.35)", color: "var(--red)" }}>
            <XCircle size={16} />
            <p className="text-xs font-semibold">Some permissions are blocked. You can continue, then allow later in browser settings.</p>
          </div>
        ) : null}

        {locationState === "denied" && (
          <p className="text-[11px] mb-4"
            style={{ color: "var(--text-soft)" }}>
            Location is blocked for this site. Open browser site settings, allow Location, then tap Recheck Browser Permission Status.
          </p>
        )}

        {micState === "denied" && (
          <p className="text-[11px] mb-4"
            style={{ color: "var(--text-soft)" }}>
            Microphone is blocked for this site. Open browser site settings, allow Microphone, then tap Recheck Browser Permission Status.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (allGood) {
                finish(true);
                return;
              }
              void requestAll();
            }}
            disabled={busyAll}
            className="rounded-2xl py-3 font-semibold text-sm text-white disabled:opacity-70"
            style={{ background: "var(--rose)" }}
          >
            {allGood ? "Next" : busyAll ? "Requesting..." : "Enable All"}
          </button>

          <button
            type="button"
            onClick={() => finish(true)}
            className="rounded-2xl py-3 font-semibold text-sm"
            style={{ background: "var(--surface2)", border: "1px solid var(--border-mid)", color: "var(--text-soft)" }}
          >
            Use Basic Mode
          </button>
        </div>

        <button
          type="button"
          onClick={() => void refreshPermissionStatus()}
          className="mt-2 w-full rounded-2xl py-2.5 font-semibold text-xs"
          style={{ background: "rgba(12,154,176,0.1)", border: "1px solid rgba(12,154,176,0.3)", color: "var(--cyan)" }}
        >
          Recheck Browser Permission Status
        </button>

        <p className="text-[11px] mt-3 text-center" style={{ color: "var(--muted)" }}>
          This popup appears first time only. Basic mode still works even when permissions are denied.
        </p>
      </div>
    </div>
  );
}
