import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, MapPin, Train, X } from "lucide-react";
import { MapView } from "@/components/MapView";
import { Overlay } from "@/components/Overlay";
import { StationPanel } from "@/components/StationPanel";
import { TrainPanel } from "@/components/TrainPanel";
import { LinePanel } from "@/components/LinePanel";
import { SearchBox } from "@/components/SearchBox";
import { LINES, LINE_BY_ID, STATIONS } from "@/data/krl";
import { DAY_START, DAY_END } from "@/lib/simulation";

// Current Jakarta (WIB, UTC+7) time as seconds since midnight, independent of
// the browser's timezone, so the simulation always runs on Jakarta's clock.
function jakartaSeconds(): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const wib = new Date(utcMs + 7 * 3600000);
  return wib.getHours() * 3600 + wib.getMinutes() * 60 + wib.getSeconds();
}

// Map the real clock into the service-day window [03:00, 02:30 next day]. Hours
// after midnight belong to the previous service day (extended seconds); the dead
// window 02:30–03:00 falls back to the start of service.
function serviceNow(): number {
  let s = jakartaSeconds();
  if (s < DAY_START) s += 86400;
  if (s >= DAY_END) s = DAY_START;
  return s;
}

// We persist the playback config to sessionStorage so a "soft refresh" (e.g.
// returning to the page / back-forward) keeps your place, while a "hard refresh"
// (a full page reload) starts fresh on live tracking — as does first-time open.
const STORE_KEY = "mini-jabo-sim";
interface SimConfig {
  simSeconds: number;
  speed: number;
  playing: boolean;
}
function loadConfig(): SimConfig | null {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (nav?.type === "reload") return null; // hard refresh -> reset to live
    const raw = sessionStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as SimConfig) : null; // null -> first open
  } catch {
    return null;
  }
}

export function Home() {
  const saved = useRef(loadConfig()).current;
  const initialSeconds = useRef(saved?.simSeconds ?? serviceNow()).current;
  const [simSeconds, setSimSeconds] = useState(initialSeconds);
  const [trainCount, setTrainCount] = useState(0);
  const [speed, setSpeed] = useState(saved?.speed ?? 1);
  const [playing, setPlaying] = useState(saved?.playing ?? true);
  const [visibleLines, setVisibleLines] = useState<Set<string> | null>(null);
  // The sidebar is a small navigation stack: a base panel (line OR station) with
  // an optional train detail layered on top. `selectedTrain` takes priority,
  // then `selectedStation`, then `selectedLine`. Keeping the base set lets the
  // train/station panels offer a "back" to wherever they were opened from.
  const [selectedLine, setSelectedLine] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<string | null>(null);
  const [selectedTrain, setSelectedTrain] = useState<string | null>(null);
  const [followTrain, setFollowTrain] = useState<string | null>(null);
  // Minimize collapses the open sidebar to a chip without losing the selection
  // (so it can be reopened with the same item) — handy on mobile.
  const [minimized, setMinimized] = useState(false);

  const seekRef = useRef<((seconds: number) => void) | null>(null);
  const panToStationRef = useRef<((stationId: string) => void) | null>(null);

  // Stop following whenever the open train changes or the panel closes.
  useEffect(() => {
    setFollowTrain(null);
  }, [selectedTrain]);

  // A fresh selection always opens expanded.
  useEffect(() => {
    setMinimized(false);
  }, [selectedTrain, selectedStation, selectedLine]);

  const closeSidebar = useCallback(() => {
    setSelectedTrain(null);
    setSelectedStation(null);
    setSelectedLine(null);
  }, []);

  // Open a line (fresh base).
  const selectLine = useCallback((id: string) => {
    setSelectedTrain(null);
    setSelectedStation(null);
    setSelectedLine(id);
  }, []);

  // Open a station from the MAP — a fresh base, no "back" target.
  const selectStation = useCallback((id: string) => {
    setSelectedTrain(null);
    setSelectedLine(null);
    setSelectedStation(id);
  }, []);

  // Open a station from the LINE panel — keep the line underneath for "back".
  const selectStationFromLine = useCallback((id: string) => {
    setSelectedTrain(null);
    setSelectedStation(id);
  }, []);

  // Open a train as a fresh base (from search) — no "back" target.
  const selectTrainFresh = useCallback((id: string) => {
    setSelectedStation(null);
    setSelectedLine(null);
    setSelectedTrain(id);
  }, []);

  // Keep the latest config in sessionStorage for soft-refresh restore.
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ simSeconds, speed, playing }));
    } catch {
      // storage unavailable (private mode etc.) — non-fatal.
    }
  }, [simSeconds, speed, playing]);

  const handleTick = useCallback((s: number, count: number) => {
    setSimSeconds(s);
    setTrainCount(count);
  }, []);

  const handleSeek = useCallback((seconds: number) => {
    seekRef.current?.(seconds); // jump the running simulation
    setSimSeconds(seconds); // keep the slider/clock responsive while dragging
  }, []);

  // Jump to the real current time, play at 1× — "live tracking" of actual trains.
  const handleLive = useCallback(() => {
    const now = serviceNow();
    seekRef.current?.(now);
    setSimSeconds(now);
    setSpeed(1);
    setPlaying(true);
  }, []);

  const toggleLine = useCallback((ids: string[]) => {
    setVisibleLines((prev) => {
      const all = LINES.map((l) => l.id);
      const current = prev ?? new Set(all);
      const next = new Set(current);
      // Toggle the whole group together: if all on, turn off; else turn on.
      const allOn = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (allOn) next.delete(id);
        else next.add(id);
      }
      // All-on collapses back to null (the "show everything" state).
      if (next.size === all.length) return null;
      return next;
    });
  }, []);

  return (
    <main className="app-shell relative w-screen overflow-hidden">
      <MapView
        speed={speed}
        playing={playing}
        visibleLines={visibleLines}
        initialSeconds={initialSeconds}
        onTick={handleTick}
        seekRef={seekRef}
        selectedStation={selectedStation}
        onSelectStation={selectStation}
        onSelectTrain={setSelectedTrain}
        selectedTrain={selectedTrain}
        followTrain={followTrain}
        onStopFollow={() => setFollowTrain(null)}
        panToStationRef={panToStationRef}
      />
      <Overlay
        simSeconds={simSeconds}
        trainCount={trainCount}
        speed={speed}
        playing={playing}
        visibleLines={visibleLines}
        onSpeed={setSpeed}
        onTogglePlay={() => setPlaying((p) => !p)}
        onToggleLine={toggleLine}
        onSelectLine={selectLine}
        onSeek={handleSeek}
        onLive={handleLive}
      />
      {/* Full sidebar — a train, station, or line detail. Hidden while minimized. */}
      {!minimized && selectedTrain ? (
        <TrainPanel
          trainId={selectedTrain}
          simSeconds={simSeconds}
          onClose={closeSidebar}
          onMinimize={() => setMinimized(true)}
          onBack={
            selectedStation || selectedLine ? () => setSelectedTrain(null) : undefined
          }
          following={followTrain === selectedTrain}
          onToggleFollow={() =>
            setFollowTrain((f) => (f === selectedTrain ? null : selectedTrain))
          }
        />
      ) : !minimized && selectedStation ? (
        <StationPanel
          stationId={selectedStation}
          simSeconds={simSeconds}
          onClose={closeSidebar}
          onMinimize={() => setMinimized(true)}
          onBack={selectedLine ? () => setSelectedStation(null) : undefined}
          onSelectTrain={setSelectedTrain}
          onViewLocation={() => panToStationRef.current?.(selectedStation)}
        />
      ) : !minimized && selectedLine ? (
        <LinePanel
          lineId={selectedLine}
          simSeconds={simSeconds}
          onClose={closeSidebar}
          onMinimize={() => setMinimized(true)}
          onSelectStation={selectStationFromLine}
          onSelectTrain={setSelectedTrain}
        />
      ) : null}

      {/* Top-right cluster: the minimized chip (left) + search (rightmost). Shown
          whenever a full sidebar isn't occupying the right edge. The search icon
          always sits at the far right; the chip, if any, sits to its left. */}
      {(minimized || !(selectedTrain || selectedStation || selectedLine)) && (
        <div className="pointer-events-none absolute right-3 top-3 z-30 flex items-start gap-2">
          {minimized && (selectedTrain || selectedStation || selectedLine) && (
            <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-[#0f131c]/95 py-1 pl-3 pr-1 shadow-xl backdrop-blur-md">
              <button
                onClick={() => setMinimized(false)}
                className="flex items-center gap-2 text-sm text-white"
                aria-label="Expand panel"
              >
                {selectedTrain ? (
                  <Train className="h-4 w-4 shrink-0 text-white/70" />
                ) : selectedStation ? (
                  <MapPin className="h-4 w-4 shrink-0 text-white/70" />
                ) : (
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: LINE_BY_ID[selectedLine!]?.color }}
                  />
                )}
                <span className="max-w-[40vw] truncate font-medium">
                  {selectedTrain
                    ? `Train ${selectedTrain}`
                    : selectedStation
                      ? STATIONS[selectedStation].name
                      : LINE_BY_ID[selectedLine!]?.name}
                </span>
                <Maximize2 className="h-3.5 w-3.5 shrink-0 text-white/40" />
              </button>
              <button
                onClick={closeSidebar}
                aria-label="Close"
                className="rounded-full p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <SearchBox onSelectStation={selectStation} onSelectTrain={selectTrainFresh} />
        </div>
      )}
    </main>
  );
}
