import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronsRight, Crosshair, X } from "lucide-react";
import { STATIONS, LINES } from "@/data/krl";
import { stationSchedule } from "@/lib/simulation";

interface StationPanelProps {
  stationId: string;
  simSeconds: number;
  onClose: () => void;
  /** Collapse the panel to a chip without losing the selection. */
  onMinimize: () => void;
  /** Go back to the line view this station was opened from (if any). */
  onBack?: () => void;
  /** Open the train detail view for a train listed here. */
  onSelectTrain: (trainId: string) => void;
  /** Pan the map camera to this station's position. */
  onViewLocation: () => void;
}

const ROW_H = 34; // px, fixed so we can scroll to "now"

function formatClock(s: number): string {
  const total = Math.floor(s);
  const hh = String(Math.floor(total / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor(total / 60) % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function StationPanel({
  stationId,
  simSeconds,
  onClose,
  onMinimize,
  onBack,
  onSelectTrain,
  onViewLocation,
}: StationPanelProps) {
  const station = STATIONS[stationId];
  const stops = useMemo(() => stationSchedule(stationId), [stationId]);

  // Past trains are hidden by default; the checkbox reveals them.
  const [showPast, setShowPast] = useState(false);
  // Tapping a line chip filters the table to that line (null = all lines).
  const [lineFilter, setLineFilter] = useState<string | null>(null);
  useEffect(() => setLineFilter(null), [stationId]); // reset when the station changes

  const visibleStops = useMemo(() => {
    let v = showPast ? stops : stops.filter((s) => s.timeSec > simSeconds);
    if (lineFilter) v = v.filter((s) => s.lineName === lineFilter);
    return v;
  }, [stops, showPast, simSeconds, lineFilter]);

  // Lines that serve this station (deduplicated by name, e.g. both Cikarang loops).
  const lines = useMemo(() => {
    const seen = new Map<string, { name: string; color: string }>();
    for (const line of LINES) {
      if (line.stations.includes(stationId) && !seen.has(line.name)) {
        seen.set(line.name, { name: line.name, color: line.color });
      }
    }
    return [...seen.values()];
  }, [stationId]);

  // Scroll to the first upcoming train when a station opens or past trains are
  // toggled (no-op when past trains are hidden, since the list starts at "now").
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first = visibleStops.findIndex((s) => s.timeSec > simSeconds);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = first > 0 ? Math.max(0, first * ROW_H - 80) : 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stationId, showPast, lineFilter]);

  return (
    <aside className="absolute right-0 top-0 z-20 flex h-full w-[360px] max-w-[85vw] flex-col border-l border-white/10 bg-[#0f131c]/95 backdrop-blur-md">
      <div className="flex items-start justify-between gap-2 px-4 pb-3 pt-4">
        <div className="flex min-w-0 items-start gap-2">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Back"
              className="-ml-1 mt-0.5 rounded-md p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <div className="min-w-0">
          <h2 className="text-lg font-semibold text-white">{station.name}</h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {lines.map((l) => {
              const active = lineFilter === l.name;
              return (
                <button
                  key={l.name}
                  onClick={() => setLineFilter(active ? null : l.name)}
                  aria-pressed={active}
                  title={active ? `Show all lines` : `Show only ${l.name}`}
                  className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs transition-colors ${
                    active
                      ? "bg-white/20 text-white ring-1 ring-white/50"
                      : "bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: l.color }} />
                  {l.name}
                </button>
              );
            })}
          </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            onClick={onMinimize}
            aria-label="Minimize"
            title="Minimize"
            className="rounded-md p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronsRight className="h-5 w-5" />
          </button>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-3">
        <button
          onClick={onViewLocation}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-white/10 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/15"
        >
          <Crosshair className="h-4 w-4" />
          View Station Location
        </button>
      </div>

      <label className="flex cursor-pointer items-center gap-2 border-t border-white/10 px-4 py-2 text-xs text-white/70 transition-colors hover:text-white/90">
        <input
          type="checkbox"
          checked={showPast}
          onChange={(e) => setShowPast(e.target.checked)}
          className="h-3.5 w-3.5 accent-emerald-400"
        />
        Show Past Trains
      </label>

      <div className="flex items-center gap-2 border-y border-white/10 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/40">
        <span className="w-12 shrink-0">Time</span>
        <span className="w-12 shrink-0">Train</span>
        <span className="flex-1">Destination</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {visibleStops.length === 0 && (
          <p className="px-4 py-6 text-sm text-white/40">
            {stops.length === 0
              ? "No scheduled trains."
              : lineFilter
                ? `No ${showPast ? "" : "upcoming "}${lineFilter} trains.`
                : `No ${showPast ? "scheduled" : "upcoming"} trains.`}
          </p>
        )}
        {visibleStops.map((s, i) => {
          const past = s.timeSec <= simSeconds;
          return (
            <button
              key={`${s.trainId}-${i}`}
              onClick={() => onSelectTrain(s.trainId)}
              title={`${s.lineName} → ${s.destination} · view train ${s.trainId}`}
              className={`flex w-full items-center gap-2 border-b border-white/5 px-4 text-left text-sm transition-colors hover:bg-white/[0.04] ${
                past ? "text-white/30" : "text-white/90"
              }`}
              style={{ height: ROW_H }}
            >
              <span className="w-12 shrink-0 font-mono tabular-nums">{formatClock(s.timeSec)}</span>
              <span className="flex w-12 shrink-0 items-center gap-1.5 font-mono text-xs">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: s.color, opacity: past ? 0.4 : 1 }}
                />
                {s.trainId}
              </span>
              <span className="flex-1 truncate">{s.destination}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
