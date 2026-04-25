"use client";
import { useEffect, useRef, useState } from "react";
import { CameraOff } from "lucide-react";

interface CameraViewProps {
  onObstacleDetected: (detected: boolean) => void;
  active: boolean;
}

export default function CameraView({ onObstacleDetected, active }: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastAvgRef = useRef(128);
  const [permitted, setPermitted] = useState<boolean | null>(null);
  const [cameraHint, setCameraHint] = useState("No access");

  useEffect(() => {
    if (!active) {
      if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
      return;
    }

    queueMicrotask(() => setPermitted(null));

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      queueMicrotask(() => {
        setPermitted(false);
        setCameraHint("Camera needs HTTPS and browser permission.");
      });
      return;
    }

    const constraintsList: MediaStreamConstraints[] = [
      { video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      { video: { facingMode: "environment" }, audio: false },
      { video: true, audio: false },
    ];

    let cancelled = false;

    const openCamera = async () => {
      for (const constraints of constraintsList) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (cancelled) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }

          streamRef.current = stream;
          const video = videoRef.current;
          if (video) {
            video.srcObject = stream;
            video.onloadedmetadata = () => { video.play().catch(() => {}); };
          }
          setCameraHint("Phone camera connected");
          setPermitted(true);
          return;
        } catch {
          // Try the next fallback constraints.
        }
      }

      setPermitted(false);
      setCameraHint("Unable to open phone camera. Allow access in browser settings.");
    };

    void openCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    };
  }, [active]);

  useEffect(() => {
    if (!permitted) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    const analyze = () => {
      if (video.readyState >= 2) {
        canvas.width = 80; canvas.height = 60;
        ctx.drawImage(video, 0, 0, 80, 60);
        // Sample center 40x30 region for motion/obstacle
        const { data } = ctx.getImageData(20, 15, 40, 30);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
        const avg = sum / (data.length / 4);
        const delta = Math.abs(avg - lastAvgRef.current);
        onObstacleDetected(delta > 20);
        lastAvgRef.current = avg * 0.25 + lastAvgRef.current * 0.75;
      }
      rafRef.current = requestAnimationFrame(analyze);
    };

    video.addEventListener("playing", () => { rafRef.current = requestAnimationFrame(analyze); }, { once: true });
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [permitted, onObstacleDetected]);

  if (!active) return null;

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden"
      style={{ background: "#0a0a0a" }}>
      {permitted === false && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <CameraOff size={20} style={{ color: "#475569" }} />
          <p className="text-xs text-center px-2" style={{ color: "#475569" }}>{cameraHint}</p>
        </div>
      )}
      {permitted === null && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-4 h-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
        </div>
      )}
      <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
      <canvas ref={canvasRef} className="hidden" />
      {/* Scan line overlay */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: "rgba(6,182,212,0.04)" }} />
      {/* Corner brackets */}
      {[["top-1 left-1","border-t border-l"],["top-1 right-1","border-t border-r"],
        ["bottom-1 left-1","border-b border-l"],["bottom-1 right-1","border-b border-r"]].map(([pos, border], i) => (
        <div key={i} className={`absolute ${pos} w-3 h-3 ${border}`}
          style={{ borderColor: "rgba(6,182,212,0.7)" }} />
      ))}
      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-xs font-bold px-2 py-0.5 rounded"
        style={{ background: "rgba(0,0,0,0.5)", color: "rgba(6,182,212,0.9)", fontSize: 8, letterSpacing: "0.1em" }}>
        LIVE CAM
      </div>
    </div>
  );
}
