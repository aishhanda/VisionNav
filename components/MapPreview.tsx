"use client";
import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

interface MapPreviewProps {
  fromLat?: number; fromLon?: number; fromLabel?: string;
  toLat?: number;   toLon?: number;   toLabel?: string;
}

function makePin(text: string, color: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
  const pill = document.createElement("div");
  pill.textContent = text;
  pill.style.cssText = `background:${color};color:#fff;font-family:Manrope,Segoe UI,sans-serif;font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.25);margin-bottom:3px;`;
  const stem = document.createElement("div");
  stem.style.cssText = `width:2px;height:5px;background:${color};`;
  const dot = document.createElement("div");
  dot.style.cssText = `width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 0 0 3px ${color}55;`;
  wrap.appendChild(pill); wrap.appendChild(stem); wrap.appendChild(dot);
  return wrap;
}

async function fetchRoute(fromLon: number, fromLat: number, toLon: number, toLat: number): Promise<[number, number][]> {
  const url = `https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.code !== "Ok") return [];
  return data.routes[0].geometry.coordinates as [number, number][];
}

export default function MapPreview({ fromLat, fromLon, fromLabel, toLat, toLon, toLabel }: MapPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }

    const hasRoute = fromLat !== undefined && fromLon !== undefined && toLat !== undefined && toLon !== undefined;
    const center: [number, number] = hasRoute
      ? [(fromLon! + toLon!) / 2, (fromLat! + toLat!) / 2]
      : [78.9629, 20.5937]; // India center

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center,
      zoom: hasRoute ? 5 : 4,
      pitch: 0,
      interactive: false,
      attributionControl: false,
    });

    map.on("styleimagemissing", (e) => {
      if (!map.hasImage(e.id)) map.addImage(e.id, new ImageData(1, 1));
    });

    map.on("load", async () => {
      if (!hasRoute) return;

      const coords = await fetchRoute(fromLon!, fromLat!, toLon!, toLat!);
      if (!coords.length) return;

      map.addSource("route", {
        type: "geojson",
        data: { type: "Feature", geometry: { type: "LineString", coordinates: coords }, properties: {} },
      });
      map.addLayer({ id: "route-glow", type: "line", source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#06B6D4", "line-width": 8, "line-opacity": 0.2, "line-blur": 6 },
      });
      map.addLayer({ id: "route-line", type: "line", source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#06B6D4", "line-width": 3, "line-opacity": 1 },
      });

      new maplibregl.Marker({ element: makePin(fromLabel || "From", "#06B6D4"), anchor: "bottom" })
        .setLngLat([fromLon!, fromLat!]).addTo(map);
      new maplibregl.Marker({ element: makePin(toLabel || "To", "#10B981"), anchor: "bottom" })
        .setLngLat([toLon!, toLat!]).addTo(map);

      // Fit map to route bounds
      const lngs = coords.map(c => c[0]);
      const lats = coords.map(c => c[1]);
      map.fitBounds(
        [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        { padding: 40, duration: 800 }
      );
    });

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, [fromLat, fromLon, toLat, toLon, fromLabel, toLabel]);

  return (
    <div ref={containerRef} className="w-full h-full relative">
      {!fromLat && !toLat && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none"
          style={{ background: "rgba(248,250,252,0.7)" }}>
          <div className="w-10 h-10 rounded-full flex items-center justify-center"
            style={{ background: "rgba(6,182,212,0.1)" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
          </div>
          <p style={{ color: "#94A3B8", fontSize: 12, fontWeight: 600 }}>Search From & To to see route</p>
        </div>
      )}
    </div>
  );
}
