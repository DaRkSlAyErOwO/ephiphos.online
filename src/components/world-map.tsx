import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import { computeBounds } from "@/lib/travel/geo";
import type { CorridorStop } from "@/lib/travel/services";
import type { BranchItem, BranchResult, Origin, PlaceRecord, TreeSelection } from "@/lib/travel/types";

interface WorldMapProps {
  branch: BranchResult;
  activeSelection: TreeSelection;
  selectedPlace: PlaceRecord | null;
  origin: Origin | null;
  routeCoords: Array<[number, number]> | null;
  fuelStops: CorridorStop[];
  foodStops: CorridorStop[];
  hoveredItemId: string | null;
  onSelectNode: (selection: TreeSelection) => void;
}

/** Build a spherical GeoJSON latitude/longitude graticule grid (every 15 degrees). */
function buildGraticuleGeoJson(step = 15) {
  const features: Array<{
    type: "Feature";
    properties: { major: boolean };
    geometry: { type: "LineString"; coordinates: Array<[number, number]> };
  }> = [];

  // Meridians (longitude lines)
  for (let lon = -180; lon < 180; lon += step) {
    const coords: Array<[number, number]> = [];
    for (let lat = -85; lat <= 85; lat += 2) {
      coords.push([lon, lat]);
    }
    features.push({
      type: "Feature",
      properties: { major: lon % 45 === 0 },
      geometry: { type: "LineString", coordinates: coords },
    });
  }

  // Parallels (latitude lines)
  for (let lat = -75; lat <= 75; lat += step) {
    const coords: Array<[number, number]> = [];
    for (let lon = -180; lon <= 180; lon += 3) {
      coords.push([lon, lat]);
    }
    features.push({
      type: "Feature",
      properties: { major: lat === 0 || Math.abs(lat) === 30 || Math.abs(lat) === 60 },
      geometry: { type: "LineString", coordinates: coords },
    });
  }

  return { type: "FeatureCollection" as const, features };
}

const OPENFREEMAP_DARK_STYLE = "https://tiles.openfreemap.org/styles/dark";

function markerEl(
  item: BranchItem,
  isSelected: boolean,
  isBest: boolean,
  isNearest: boolean,
  isHovered: boolean,
  compact: boolean,
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", `${item.label}, Ephiphos score ${item.score}`);
  btn.title = `${item.label} (Ephiphos score ${item.score})`;
  btn.className = "ep-marker";
  if (isSelected) btn.dataset.state = "selected";
  else if (isHovered) btn.dataset.state = "hovered";
  else if (isBest) btn.dataset.state = "best";
  else if (isNearest) btn.dataset.state = "nearest";
  else if (item.isTop5) btn.dataset.state = "top5";

  const showLabel = !compact || isSelected || isBest || isNearest || isHovered;
  if (!showLabel) btn.dataset.compact = "true";

  const dot = document.createElement("span");
  dot.className = "ep-marker-dot";
  btn.appendChild(dot);

  const label = document.createElement("span");
  label.className = "ep-marker-label";
  label.textContent = item.label;
  btn.appendChild(label);

  return btn;
}

export function WorldMap({
  branch,
  activeSelection,
  selectedPlace,
  origin,
  routeCoords,
  fuelStops,
  foodStops,
  hoveredItemId,
  onSelectNode,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const mlRef = useRef<typeof import("maplibre-gl") | null>(null);
  const isInteractingRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const isGlobeView = activeSelection.level === "earth" && branch.mode === "drill" && !routeCoords;

  // Initialize MapLibre spherical globe once on the client.
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    (async () => {
      try {
        const [mod, workerMod] = await Promise.all([
          import("maplibre-gl"),
          import("maplibre-gl/dist/maplibre-gl-worker.mjs?url"),
        ]);
        if (cancelled) return;
        mod.setWorkerUrl(workerMod.default);
        mlRef.current = mod;

        const isMobile = container.clientWidth < 600;
        const map = new mod.Map({
          container,
          style: OPENFREEMAP_DARK_STYLE,
          center: [38, 22],
          zoom: isMobile ? 0.95 : 1.75,
          minZoom: 0.45,
          maxZoom: 17,
          attributionControl: { compact: false },
          renderWorldCopies: true,
        });
        map.addControl(new mod.NavigationControl({ showCompass: false }), "top-right");

        const stopSpin = () => {
          isInteractingRef.current = true;
        };
        map.on("mousedown", stopSpin);
        map.on("touchstart", stopSpin);
        map.on("wheel", stopSpin);

        map.on("load", () => {
          if (cancelled) return;

          // Enable true 3D spherical globe + dark monochrome atmospheric rim.
          map.setProjection({ type: "globe" });
          map.setSky({
            "sky-color": "#020203",
            "horizon-color": "#26262e",
            "fog-color": "#09090c",
            "sky-horizon-blend": 0.3,
            "horizon-fog-blend": 0.5,
            "fog-ground-blend": 0.2,
            "atmosphere-blend": 0.85,
          });

          // Tune base layers to crisp obsidian-charcoal monochrome (no blue cast).
          const styleLayers = map.getStyle()?.layers ?? [];
          for (const lyr of styleLayers) {
            if (lyr.type === "background") {
              map.setPaintProperty(lyr.id, "background-color", "#141418");
            } else if (lyr.id.includes("water") && lyr.type === "fill") {
              map.setPaintProperty(lyr.id, "fill-color", "#050507");
            } else if (lyr.id.includes("boundary") && lyr.type === "line") {
              map.setPaintProperty(lyr.id, "line-color", "#454550");
            } else if ((lyr.id.includes("park") || lyr.id.includes("landcover")) && lyr.type === "fill") {
              map.setPaintProperty(lyr.id, "fill-color", "#19191f");
            }
          }

          // Add spherical black wireframe graticule grid (15° meridians & parallels).
          if (!map.getSource("graticule")) {
            map.addSource("graticule", {
              type: "geojson",
              data: buildGraticuleGeoJson(15),
            });
            map.addLayer({
              id: "graticule-casing",
              type: "line",
              source: "graticule",
              paint: {
                "line-color": "#000000",
                "line-width": ["case", ["get", "major"], 2.4, 1.5],
                "line-opacity": 0.85,
              },
            });
            map.addLayer({
              id: "graticule-line",
              type: "line",
              source: "graticule",
              paint: {
                "line-color": ["case", ["get", "major"], "#4a4a55", "#2a2a33"],
                "line-width": ["case", ["get", "major"], 1.0, 0.65],
                "line-opacity": 0.9,
              },
            });
          }

          // Add luminous white-on-obsidian route polyline layers.
          if (!map.getSource("ep-route")) {
            map.addSource("ep-route", {
              type: "geojson",
              data: { type: "FeatureCollection", features: [] },
            });
            map.addLayer({
              id: "ep-route-casing",
              type: "line",
              source: "ep-route",
              layout: { "line-join": "round", "line-cap": "round" },
              paint: {
                "line-color": "#020203",
                "line-width": 8,
                "line-opacity": 0.95,
              },
            });
            map.addLayer({
              id: "ep-route-glow",
              type: "line",
              source: "ep-route",
              layout: { "line-join": "round", "line-cap": "round" },
              paint: {
                "line-color": "#ffffff",
                "line-width": 6,
                "line-blur": 4,
                "line-opacity": 0.25,
              },
            });
            map.addLayer({
              id: "ep-route-line",
              type: "line",
              source: "ep-route",
              layout: { "line-join": "round", "line-cap": "round" },
              paint: {
                "line-color": "#fafafa",
                "line-width": 3.2,
              },
            });
          }

          setMapReady(true);
        });

        map.on("error", (ev) => {
          const msg = (ev?.error as Error | undefined)?.message ?? "";
          if (msg.toLowerCase().includes("webgl")) {
            setMapError("WebGL is unavailable in this browser.");
          }
        });

        mapRef.current = map;
      } catch (err) {
        if (!cancelled) {
          setMapError(err instanceof Error ? err.message : "Could not load MapLibre GL.");
        }
      }
    })();

    return () => {
      cancelled = true;
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Gentle ambient rotation while idling on the Earth sphere (respects reduced motion).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !isGlobeView) return;
    isInteractingRef.current = false;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (!isInteractingRef.current && map.getZoom() < 2.2) {
        const center = map.getCenter();
        map.jumpTo({ center: [center.lng + dt * 0.004, center.lat] });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mapReady, isGlobeView]);

  // Resize observer so mobile bottom-sheet changes stay crisp.
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container) return;
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container);
    return () => ro.disconnect();
  }, [mapReady]);

  // Sync markers, route polyline, and camera bounds with tree selection & trip plan.
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !mapReady) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    const routeSource = map.getSource("ep-route") as
      | { setData: (data: unknown) => void }
      | undefined;
    if (routeSource) {
      if (routeCoords && routeCoords.length >= 2) {
        routeSource.setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: routeCoords,
              },
            },
          ],
        });
      } else {
        routeSource.setData({ type: "FeatureCollection", features: [] });
      }
    }

    // Subtle graticule opacity: crisp black grid on globe, softer on zoomed street/route views.
    const isRouteOrPlace = Boolean(routeCoords && routeCoords.length >= 2) || activeSelection.level === "place";
    if (map.getLayer("graticule-line")) {
      map.setPaintProperty("graticule-line", "line-opacity", isRouteOrPlace ? 0.25 : 0.92);
      map.setPaintProperty("graticule-casing", "line-opacity", isRouteOrPlace ? 0.2 : 0.88);
    }

    // Origin marker
    if (origin) {
      const el = document.createElement("div");
      el.className = "ep-origin-pin";
      el.setAttribute("aria-label", `Starting point: ${origin.label}`);
      el.innerHTML = `<span class="ep-origin-ring"></span><span class="ep-origin-label"></span>`;
      const lbl = el.querySelector(".ep-origin-label");
      if (lbl) lbl.textContent = `Start: ${origin.label}`;
      markersRef.current.push(
        new ml.Marker({ element: el, anchor: "center" })
          .setLngLat([origin.lon, origin.lat])
          .addTo(map),
      );
    }

    // Corridor stops when viewing a route
    if (routeCoords && routeCoords.length >= 2) {
      isInteractingRef.current = true;
      for (const stop of fuelStops) {
        const el = document.createElement("div");
        el.className = "ep-stop-pin ep-stop-fuel";
        el.title = `Fuel: ${stop.name} (${stop.positionLabel})`;
        el.textContent = "F";
        markersRef.current.push(
          new ml.Marker({ element: el, anchor: "center" })
            .setLngLat([stop.lon, stop.lat])
            .addTo(map),
        );
      }
      for (const stop of foodStops) {
        const el = document.createElement("div");
        el.className = "ep-stop-pin ep-stop-food";
        el.title = `Food: ${stop.name} (${stop.positionLabel})`;
        el.textContent = "E";
        markersRef.current.push(
          new ml.Marker({ element: el, anchor: "center" })
            .setLngLat([stop.lon, stop.lat])
            .addTo(map),
        );
      }
      if (selectedPlace) {
        const destEl = document.createElement("div");
        destEl.className = "ep-dest-pin";
        destEl.innerHTML = `<span class="ep-dest-dot"></span><span class="ep-marker-label"></span>`;
        const lbl = destEl.querySelector(".ep-marker-label");
        if (lbl) lbl.textContent = selectedPlace.name;
        markersRef.current.push(
          new ml.Marker({ element: destEl, anchor: "center" })
            .setLngLat([selectedPlace.lon, selectedPlace.lat])
            .addTo(map),
        );
      }
      const routePts = routeCoords.map(([lon, lat]) => ({ lat, lon }));
      const bounds = computeBounds(routePts);
      map.fitBounds(bounds, { padding: 68, duration: 700, maxZoom: 12 });
      return;
    }

    // Regular branch markers (tree <-> map sync)
    const compact = branch.items.length > 8;
    for (const item of branch.items) {
      const isSelected =
        activeSelection.level === "place" &&
        item.selection.level === "place" &&
        activeSelection.placeId === item.selection.placeId;
      const isBest = branch.best?.id === item.id;
      const isNearest = branch.nearest?.id === item.id;
      const isHovered = hoveredItemId === item.id;

      const el = markerEl(item, isSelected, isBest, isNearest, isHovered, compact);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        isInteractingRef.current = true;
        onSelectNode(item.selection);
      });
      markersRef.current.push(
        new ml.Marker({ element: el, anchor: "center" })
          .setLngLat([item.lon, item.lat])
          .addTo(map),
      );
    }

    // Frame camera smoothly
    if (selectedPlace && activeSelection.level === "place" && !routeCoords) {
      isInteractingRef.current = true;
      map.flyTo({
        center: [selectedPlace.lon, selectedPlace.lat],
        zoom: 10.6,
        duration: 750,
      });
    } else if (isGlobeView) {
      const isMobile = (containerRef.current?.clientWidth ?? 800) < 600;
      map.flyTo({
        center: [38, 22],
        zoom: isMobile ? 0.95 : 1.75,
        duration: 700,
      });
    } else if (branch.items.length === 1) {
      isInteractingRef.current = true;
      map.flyTo({
        center: [branch.items[0].lon, branch.items[0].lat],
        zoom: 9.5,
        duration: 700,
      });
    } else if (branch.items.length > 1) {
      isInteractingRef.current = true;
      const bounds = computeBounds(branch.items.map((i) => ({ lat: i.lat, lon: i.lon })));
      map.fitBounds(bounds, { padding: 72, duration: 700, maxZoom: 11 });
    }
  }, [
    mapReady,
    branch,
    activeSelection,
    selectedPlace,
    origin,
    routeCoords,
    fuelStops,
    foodStops,
    hoveredItemId,
    isGlobeView,
    onSelectNode,
  ]);

  return (
    <div className="ep-map-stage">
      <div className="ep-void-grid" aria-hidden="true" />
      <div className="ep-globe-rim" data-hidden={!isGlobeView} aria-hidden="true" />
      <div ref={containerRef} className="h-full w-full" aria-label="Interactive OpenStreetMap globe" />
      {mapError && (
        <div className="absolute inset-x-4 top-4 z-10 rounded-xl border border-caution-line bg-caution-soft p-3 text-xs text-caution">
          Map error: {mapError}
        </div>
      )}
    </div>
  );
}
