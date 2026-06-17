import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { linesGeoJSON, stationsGeoJSON, trainsGeoJSON } from "@/lib/geojson";
import { trainsAt, DAY_START, DAY_END, DAY_SPAN, type Train } from "@/lib/simulation";
import { LINE_BY_ID, STATIONS } from "@/data/krl";

interface MapViewProps {
  /** Simulated clock speed multiplier (e.g. 1, 10, 60). */
  speed: number;
  playing: boolean;
  /** Line ids to show; null shows all. */
  visibleLines: Set<string> | null;
  /** Initial clock value, seconds since local midnight. */
  initialSeconds: number;
  /** Reports current sim time + active train count (throttled). */
  onTick: (simSeconds: number, trainCount: number) => void;
  /** Populated by MapView with a function to jump the sim clock to a time. */
  seekRef: React.MutableRefObject<((seconds: number) => void) | null>;
  /** Called with a station id when a station is clicked (opens the sidebar). */
  onSelectStation: (stationId: string) => void;
  /** Called with a train id when "view details" is clicked in a train popup. */
  onSelectTrain: (trainId: string) => void;
  /** Currently selected station (sidebar open); its dots are highlighted. */
  selectedStation: string | null;
  /** Train whose detail sidebar is open; its dot is highlighted. */
  selectedTrain: string | null;
  /** Train the camera should follow each frame (null = not following). */
  followTrain: string | null;
  /** Called when follow-mode ends (manual camera input, or the train leaves). */
  onStopFollow: () => void;
  /** Populated by MapView: pan the camera to a station. */
  panToStationRef: React.MutableRefObject<((stationId: string) => void) | null>;
}

// Try to extrude buildings from whatever vector source the base style uses.
function add3DBuildings(map: maplibregl.Map) {
  try {
    const layers = map.getStyle().layers ?? [];
    const building = layers.find(
      (l) =>
        (l as maplibregl.LayerSpecification & { "source-layer"?: string })[
          "source-layer"
        ] === "building" && l.type === "fill",
    ) as (maplibregl.LayerSpecification & { source?: string; "source-layer"?: string }) | undefined;
    if (!building?.source) return;
    map.addLayer({
      id: "krl-3d-buildings",
      type: "fill-extrusion",
      source: building.source,
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "fill-extrusion-color": "#222b3a",
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.85,
      },
    });
  } catch {
    // Base style without building data — skip silently.
  }
}

// Stations are drawn as small rounded squares (vs. the circular trains) so the
// two read differently on the map. A circle layer can't be square, so we
// register a canvas-drawn icon image and use it in a symbol layer.
function addStationIcon(map: maplibregl.Map) {
  if (map.hasImage("krl-station")) return;
  const pr = 2; // draw at 2× for crisp edges on HiDPI
  const size = 12; // logical px (square incl. stroke)
  const s = size * pr;
  const stroke = 1.4 * pr;
  const radius = 1 * pr; // 1px corner radius
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const x0 = stroke / 2;
  const side = s - stroke;
  ctx.beginPath();
  ctx.moveTo(x0 + radius, x0);
  ctx.arcTo(x0 + side, x0, x0 + side, x0 + side, radius);
  ctx.arcTo(x0 + side, x0 + side, x0, x0 + side, radius);
  ctx.arcTo(x0, x0 + side, x0, x0, radius);
  ctx.arcTo(x0, x0, x0 + side, x0, radius);
  ctx.closePath();
  ctx.fillStyle = "#0b0e14";
  ctx.fill();
  ctx.lineWidth = stroke;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  map.addImage("krl-station", ctx.getImageData(0, 0, s, s), { pixelRatio: pr });
}

export function MapView({
  speed,
  playing,
  visibleLines,
  initialSeconds,
  onTick,
  seekRef,
  onSelectStation,
  onSelectTrain,
  selectedStation,
  selectedTrain,
  followTrain,
  onStopFollow,
  panToStationRef,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  // Id of the train whose popup is open, so it can follow the train each frame.
  const selectedTrainRef = useRef<string | null>(null);
  // Latest rendered trains, so follow-mode can recenter on a live position.
  const lastTrainsRef = useRef<Train[]>([]);
  const onSelectStationRef = useRef(onSelectStation);
  onSelectStationRef.current = onSelectStation;
  const onSelectTrainRef = useRef(onSelectTrain);
  onSelectTrainRef.current = onSelectTrain;
  const onStopFollowRef = useRef(onStopFollow);
  onStopFollowRef.current = onStopFollow;
  // Train the animation loop should keep centered; followStart triggers the
  // initial zoom-in on the frame follow begins.
  const followTrainRef = useRef(followTrain);
  const followStartRef = useRef(false);
  useEffect(() => {
    followTrainRef.current = followTrain;
    if (followTrain) followStartRef.current = true;
  }, [followTrain]);
  const simRef = useRef(initialSeconds);

  // Latest props read by the animation loop without re-subscribing.
  const speedRef = useRef(speed);
  const playingRef = useRef(playing);
  const visibleRef = useRef(visibleLines);
  const onTickRef = useRef(onTick);
  speedRef.current = speed;
  playingRef.current = playing;
  visibleRef.current = visibleLines;
  onTickRef.current = onTick;

  // Highlight the selected station's dots (filtered by shared station id).
  const selectedStationRef = useRef(selectedStation);
  selectedStationRef.current = selectedStation;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer("krl-station-highlight")) return;
    map.setFilter("krl-station-highlight", [
      "==",
      ["get", "id"],
      selectedStation ?? "__none__",
    ] as any);
  }, [selectedStation]);

  // Highlight the dot of the train whose detail sidebar is open.
  const selectedTrainHlRef = useRef(selectedTrain);
  selectedTrainHlRef.current = selectedTrain;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer("krl-train-highlight")) return;
    map.setFilter("krl-train-highlight", [
      "==",
      ["get", "id"],
      selectedTrain ?? "__none__",
    ] as any);
  }, [selectedTrain]);

  // Apply line visibility filters when the toggle set changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const ids = visibleLines ? Array.from(visibleLines) : null;
    const filter = ids ? (["in", ["get", "id"], ["literal", ids]] as any) : null;
    const trainFilter = ids ? (["in", ["get", "lineId"], ["literal", ids]] as any) : null;
    if (map.getLayer("krl-lines")) map.setFilter("krl-lines", filter);
    if (map.getLayer("krl-trains")) map.setFilter("krl-trains", trainFilter);
  }, [visibleLines]);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
      center: [106.83, -6.235],
      zoom: 10.6,
      pitch: 55,
      bearing: -17,
      maxPitch: 75,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    // MapLibre measures the container at construction; if layout isn't settled
    // yet the canvas can come up 0-sized (map loads but renders nothing). Keep
    // it in sync with the real container size.
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);

    // Let the parent (the time slider) jump the simulation clock.
    seekRef.current = (seconds: number) => {
      simRef.current = Math.max(DAY_START, Math.min(DAY_END, seconds));
    };

    map.on("error", (e) => console.error("[map]", e.error?.message ?? e));

    let raf = 0;

    map.on("load", () => {
      map.resize();
      add3DBuildings(map);

      // --- Lines ---
      map.addSource("krl-lines", { type: "geojson", data: linesGeoJSON() });
      map.addLayer({
        id: "krl-lines",
        type: "line",
        source: "krl-lines",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.5, 14, 4],
          "line-opacity": 0.9,
        },
      });

      // --- Stations ---
      addStationIcon(map);
      map.addSource("krl-stations", { type: "geojson", data: stationsGeoJSON() });
      // Highlight ring behind the dots for the selected station (all its dots,
      // since interchanges have one dot per serving line sharing the same id).
      map.addLayer({
        id: "krl-station-highlight",
        type: "circle",
        source: "krl-stations",
        filter: ["==", ["get", "id"], "__none__"],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 6, 14, 12],
          "circle-color": "#facc15",
          "circle-opacity": 0.3,
          "circle-stroke-color": "#facc15",
          "circle-stroke-width": 2.5,
          "circle-stroke-opacity": 0.95,
        },
      });
      map.addLayer({
        id: "krl-stations",
        type: "symbol",
        source: "krl-stations",
        layout: {
          "icon-image": "krl-station",
          // Scale the 12px base icon to roughly the old circle's footprint.
          "icon-size": ["interpolate", ["linear"], ["zoom"], 9, 0.4, 14, 0.85],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
      map.addLayer({
        id: "krl-station-labels",
        type: "symbol",
        source: "krl-stations",
        minzoom: 12,
        layout: {
          "text-field": ["get", "name"],
          "text-size": 11,
          "text-offset": [0, 1.1],
          "text-anchor": "top",
          "text-font": ["Open Sans Regular", "Noto Sans Regular"],
        },
        paint: {
          "text-color": "#dfe3ea",
          "text-halo-color": "#0b0e14",
          "text-halo-width": 1.4,
        },
      });

      // --- Trains ---
      map.addSource("krl-trains", { type: "geojson", data: trainsGeoJSON([]) });
      // Highlight ring behind the dot of the train whose sidebar is open.
      map.addLayer({
        id: "krl-train-highlight",
        type: "circle",
        source: "krl-trains",
        filter: ["==", ["get", "id"], "__none__"],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 7, 14, 13],
          "circle-color": "#facc15",
          "circle-opacity": 0.25,
          "circle-stroke-color": "#facc15",
          "circle-stroke-width": 2.5,
          "circle-stroke-opacity": 0.95,
        },
      });
      map.addLayer({
        id: "krl-trains",
        type: "circle",
        source: "krl-trains",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3.5, 14, 7],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.6,
        },
      });

      // Interactions. closeOnClick is off so the train popup persists and can
      // track the train; the close button (or selecting something else) ends it.
      const popup = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: false,
        offset: 14,
        className: "krl-popup",
      });
      popup.on("close", () => (selectedTrainRef.current = null));
      map.on("mouseenter", "krl-stations", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "krl-stations", () => (map.getCanvas().style.cursor = ""));
      map.on("mouseenter", "krl-trains", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "krl-trains", () => (map.getCanvas().style.cursor = ""));
      map.on("click", "krl-stations", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        // Close any train popup and open the station sidebar.
        selectedTrainRef.current = null;
        popup.remove();
        onSelectStationRef.current(f.properties?.id as string);
      });
      map.on("click", "krl-trains", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const c = (f.geometry as GeoJSON.Point).coordinates as [number, number];
        const line = LINE_BY_ID[f.properties?.lineId];
        const color = f.properties?.color ?? "#ffffff";
        const destination = f.properties?.destination as string;
        const origin = f.properties?.origin as string;
        const trainId = f.properties?.id as string;
        selectedTrainRef.current = trainId; // follow this train each frame
        popup
          .setLngLat(c)
          .setHTML(
            `<div class="krl-pop" style="border-left-color:${color}">
               <div class="krl-pop-title">
                 <span class="krl-pop-dot" style="background:${color}"></span>
                 ${line?.name ?? "KRL"}
                 <span class="krl-pop-id">#${trainId}</span>
               </div>
               <div class="krl-pop-route">
                 <span>${origin}</span>
                 <span class="krl-pop-arrow" style="color:${color}">&rarr;</span>
                 <span class="krl-pop-dest">${destination}</span>
               </div>
               <button class="krl-pop-btn" type="button">View train details &rarr;</button>
             </div>`,
          )
          .addTo(map);
        // The popup is raw HTML; wire its button back into React. Opening the
        // train sidebar ends the popup-follow (the sidebar tracks it instead).
        popup
          .getElement()
          ?.querySelector(".krl-pop-btn")
          ?.addEventListener("click", () => {
            selectedTrainRef.current = null;
            popup.remove();
            onSelectTrainRef.current(trainId);
          });
      });

      // End follow-mode on the user's first real pan/zoom gesture. We listen to
      // raw DOM events on the canvas rather than MapLibre's dragstart/zoomstart:
      // the per-frame recenter below fights the gesture and can swallow those
      // synthetic events, so the release would intermittently never fire. DOM
      // events always arrive, and releasing here (before the next frame) stops
      // the recenter from fighting the gesture, so the pan/zoom takes effect.
      const releaseFollow = () => {
        if (!followTrainRef.current) return;
        followTrainRef.current = null;
        onStopFollowRef.current();
      };
      const canvas = map.getCanvasContainer();
      // Track pointer drags: a press that then moves past a few px is a pan
      // (rotate/pitch too); a plain click that selects a feature is not.
      let downX = 0;
      let downY = 0;
      let downId: number | null = null;
      const onPointerDown = (e: PointerEvent) => {
        downId = e.pointerId;
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (downId === null || !followTrainRef.current) return;
        if ((e.clientX - downX) ** 2 + (e.clientY - downY) ** 2 > 9) releaseFollow();
      };
      const onPointerEnd = () => (downId = null);
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerEnd);
      canvas.addEventListener("pointercancel", onPointerEnd);
      // Scroll / pinch zoom and keyboard nav (arrows, +/-) also release.
      canvas.addEventListener("wheel", releaseFollow, { passive: true });
      canvas.addEventListener("keydown", releaseFollow);

      // Pan/zoom the camera to a station's position.
      panToStationRef.current = (stationId: string) => {
        const s = STATIONS[stationId];
        if (!s) return;
        map.easeTo({ center: s.coord, zoom: Math.max(map.getZoom(), 13.5), duration: 800 });
      };

      // Apply any pending station / train highlight + line filter.
      if (selectedStationRef.current) {
        map.setFilter("krl-station-highlight", [
          "==",
          ["get", "id"],
          selectedStationRef.current,
        ] as any);
      }
      if (selectedTrainHlRef.current) {
        map.setFilter("krl-train-highlight", [
          "==",
          ["get", "id"],
          selectedTrainHlRef.current,
        ] as any);
      }
      const ids = visibleRef.current ? Array.from(visibleRef.current) : null;
      if (ids) {
        map.setFilter("krl-lines", ["in", ["get", "id"], ["literal", ids]] as any);
        map.setFilter("krl-trains", ["in", ["get", "lineId"], ["literal", ids]] as any);
      }

      // --- Animation loop ---
      let last = performance.now();
      let lastTick = 0;
      const trainsSrc = map.getSource("krl-trains") as maplibregl.GeoJSONSource;

      const frame = (now: number) => {
        const dt = (now - last) / 1000;
        last = now;
        if (playingRef.current) {
          simRef.current += dt * speedRef.current;
          if (simRef.current >= DAY_END) simRef.current -= DAY_SPAN;
        }
        let trains = trainsAt(simRef.current);
        const vis = visibleRef.current;
        if (vis) trains = trains.filter((t) => vis.has(t.lineId));
        lastTrainsRef.current = trains;
        trainsSrc.setData(trainsGeoJSON(trains));

        // Keep the popup glued to the selected train; close it once the train's
        // trip ends (or its line is hidden) and it's no longer on the map.
        const selected = selectedTrainRef.current;
        if (selected) {
          const tr = trains.find((t) => t.id === selected);
          if (tr) popup.setLngLat(tr.coord);
          else popup.remove();
        }

        // Follow-mode: keep the camera centered on the tracked train. The first
        // frame zooms in; if the train leaves the map, follow-mode ends.
        const follow = followTrainRef.current;
        if (follow) {
          const tr = trains.find((t) => t.id === follow);
          if (tr) {
            if (followStartRef.current) {
              followStartRef.current = false;
              map.jumpTo({ center: tr.coord, zoom: Math.max(map.getZoom(), 13.5) });
            } else {
              map.setCenter(tr.coord);
            }
          } else {
            followTrainRef.current = null;
            onStopFollowRef.current();
          }
        }

        if (now - lastTick > 250) {
          lastTick = now;
          onTickRef.current(simRef.current, trains.length);
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Inline sizing: maplibre adds `.maplibregl-map` to this element, which
  // collides with Tailwind's `inset-0` utility and collapses the height to 0.
  return <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />;
}
