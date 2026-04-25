"use client";
import { useEffect, useRef, useImperativeHandle, forwardRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export interface OsrmStep {
  instruction: string;
  distance: number;
  duration: number;
  coord: [number, number];
}

export interface MapViewHandle {
  updateGps: (lon: number, lat: number, accuracy: number, bearing: number, obstacle: boolean) => void;
}

interface MapViewProps {
  fromLat: number; fromLon: number; fromLabel: string;
  toLat: number;   toLon: number;   toLabel: string;
  onRouteReady?: (steps: OsrmStep[]) => void;
}

function makePin(text: string, color: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
  const pill = document.createElement("div");
  pill.textContent = text;
  pill.style.cssText = `background:${color};color:#fff;font-family:Manrope,Segoe UI,sans-serif;font-size:11px;font-weight:700;padding:3px 9px;border-radius:99px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.3);margin-bottom:4px;`;
  const stem = document.createElement("div");
  stem.style.cssText = `width:2px;height:6px;background:${color};`;
  const dot = document.createElement("div");
  dot.style.cssText = `width:14px;height:14px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 0 0 3px ${color}55;`;
  wrap.appendChild(pill); wrap.appendChild(stem); wrap.appendChild(dot);
  return wrap;
}

function parseInstruction(s: { maneuver: { type: string; modifier?: string }; name: string; distance: number }): string {
  const { type, modifier } = s.maneuver;
  const road = s.name ? `onto ${s.name}` : "";
  const dist = s.distance > 0
    ? `, continue ${s.distance >= 1000 ? (s.distance / 1000).toFixed(1) + " km" : Math.round(s.distance) + " m"}`
    : "";
  if (type === "depart") return `Start ${road}${dist}`;
  if (type === "arrive") return `You have arrived`;
  if (type === "turn") {
    const d: Record<string, string> = { left:"Turn left", right:"Turn right", "slight left":"Keep slight left", "slight right":"Keep slight right", "sharp left":"Turn sharp left", "sharp right":"Turn sharp right", uturn:"Make a U-turn" };
    return `${d[modifier||""]||"Turn"} ${road}${dist}`;
  }
  if (type === "new name")  return `Continue ${road}${dist}`;
  if (type === "continue")  return `Continue straight ${road}${dist}`;
  if (type === "merge")     return `Merge ${modifier?modifier+" ":""}${road}${dist}`;
  if (type === "roundabout"||type==="rotary") return `Enter roundabout${dist}`;
  if (type === "exit roundabout") return `Exit roundabout ${road}${dist}`;
  if (type === "fork")      return `Keep ${modifier||"straight"} at fork ${road}${dist}`;
  return `Continue ${road}${dist}`;
}

async function fetchRoute(fromLon: number, fromLat: number, toLon: number, toLat: number) {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson&steps=true`);
    const d = await r.json();
    if (d.code !== "Ok") return null;
    const route = d.routes[0];
    const coords: [number, number][] = route.geometry.coordinates;
    const steps: OsrmStep[] = [];
    for (const leg of route.legs)
      for (const s of leg.steps)
        steps.push({ instruction: parseInstruction(s), distance: Math.round(s.distance), duration: Math.round(s.duration), coord: [s.maneuver.location[0], s.maneuver.location[1]] });
    return { coords, steps };
  } catch { return null; }
}

const MapView = forwardRef<MapViewHandle, MapViewProps>(function MapView(
  { fromLat, fromLon, fromLabel, toLat, toLon, toLabel, onRouteReady }, ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<maplibregl.Map | null>(null);
  const markerRef    = useRef<maplibregl.Marker | null>(null);
  const loadedRef    = useRef(false);

  useImperativeHandle(ref, () => ({
    updateGps(lon, lat, accuracy, bearing, obstacle) {
      const map = mapRef.current;
      const marker = markerRef.current;
      if (!map || !marker || !loadedRef.current) return;

      const pos: [number, number] = [lon, lat];

      // Move user dot
      marker.setLngLat(pos);
      const el = marker.getElement() as HTMLElement;
      el.style.background = obstacle ? "#EF4444" : "#06B6D4";
      el.style.boxShadow  = obstacle
        ? "0 0 0 8px rgba(239,68,68,0.25)"
        : "0 0 0 6px rgba(6,182,212,0.25)";

      // Update accuracy circle size via GeoJSON source
      if (map.getSource("accuracy-circle")) {
        const metersPerDeg = 111320;
        const latDelta = accuracy / metersPerDeg;
        const lonDelta = accuracy / (metersPerDeg * Math.cos(lat * Math.PI / 180));
        const pts: [number, number][] = [];
        for (let i = 0; i <= 64; i++) {
          const angle = (i / 64) * 2 * Math.PI;
          pts.push([lon + lonDelta * Math.cos(angle), lat + latDelta * Math.sin(angle)]);
        }
        (map.getSource("accuracy-circle") as maplibregl.GeoJSONSource).setData({
          type: "Feature",
          geometry: { type: "Polygon", coordinates: [pts] },
          properties: {},
        });
      }

      // Smooth camera follow with bearing
      map.easeTo({
        center: pos,
        zoom: 17,
        bearing: bearing,
        pitch: 45,
        duration: 800,
        easing: t => t,
      });
    },
  }));

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; markerRef.current = null; loadedRef.current = false; }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [fromLon, fromLat],
      zoom: 14, pitch: 45, bearing: 0,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    map.on("styleimagemissing", e => { if (!map.hasImage(e.id)) map.addImage(e.id, new ImageData(1, 1)); });

    map.on("load", async () => {
      const result = await fetchRoute(fromLon, fromLat, toLon, toLat);
      if (!result) return;
      const { coords, steps } = result;
      onRouteReady?.(steps);

      // Route layers
      map.addSource("route", { type: "geojson", data: { type: "Feature", geometry: { type: "LineString", coordinates: coords }, properties: {} } });
      map.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#06B6D4", "line-width": 10, "line-opacity": 0.2, "line-blur": 6 } });
      map.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#06B6D4", "line-width": 4, "line-opacity": 1 } });

      // Accuracy circle source
      map.addSource("accuracy-circle", { type: "geojson", data: { type: "Feature", geometry: { type: "Polygon", coordinates: [[]] }, properties: {} } });
      map.addLayer({ id: "accuracy-fill", type: "fill", source: "accuracy-circle", paint: { "fill-color": "#06B6D4", "fill-opacity": 0.08 } });
      map.addLayer({ id: "accuracy-border", type: "line", source: "accuracy-circle", paint: { "line-color": "#06B6D4", "line-width": 1, "line-opacity": 0.4 } });

      // Pins
      new maplibregl.Marker({ element: makePin(fromLabel, "#06B6D4"), anchor: "bottom" }).setLngLat([fromLon, fromLat]).addTo(map);
      new maplibregl.Marker({ element: makePin(toLabel, "#10B981"), anchor: "bottom" }).setLngLat([toLon, toLat]).addTo(map);

      // User dot
      const userEl = document.createElement("div");
      userEl.style.cssText = `width:20px;height:20px;border-radius:50%;background:#06B6D4;border:3px solid #fff;box-shadow:0 0 0 6px rgba(6,182,212,0.25);transition:background 0.3s,box-shadow 0.3s;`;
      const marker = new maplibregl.Marker({ element: userEl, anchor: "center" }).setLngLat([fromLon, fromLat]).addTo(map);
      markerRef.current = marker;
      loadedRef.current = true;

      // Fit to route
      const lngs = coords.map(c => c[0]), lats = coords.map(c => c[1]);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 60, duration: 1200, pitch: 45 });
    });

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; markerRef.current = null; loadedRef.current = false; };
  }, [fromLat, fromLon, toLat, toLon, fromLabel, toLabel]); // eslint-disable-line

  return <div ref={containerRef} className="w-full h-full" />;
});

export default MapView;
