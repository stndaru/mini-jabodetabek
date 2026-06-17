import { useMemo, useState } from "react";
import { ChevronsRight, X } from "lucide-react";
import { LINES, STATIONS } from "@/data/krl";
import { lineTrains } from "@/lib/simulation";

interface LinePanelProps {
  lineId: string;
  simSeconds: number;
  onClose: () => void;
  onMinimize: () => void;
  /** Open a station's detail (with a back button to this line). */
  onSelectStation: (stationId: string) => void;
  /** Open a train's detail (with a back button to this line). */
  onSelectTrain: (trainId: string) => void;
}

const ROW_H = 38; // px

function formatClock(s: number): string {
  const total = Math.floor(s);
  const hh = String(Math.floor(total / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor(total / 60) % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

// Which distinct lines (by name) serve each station — for the per-station dots.
const LINES_BY_STATION: Record<string, { name: string; color: string }[]> = {};
for (const line of LINES) {
  for (const sid of line.stations) {
    const arr = (LINES_BY_STATION[sid] ??= []);
    if (!arr.some((x) => x.name === line.name)) arr.push({ name: line.name, color: line.color });
  }
}

export function LinePanel({
  lineId,
  simSeconds,
  onClose,
  onMinimize,
  onSelectStation,
  onSelectTrain,
}: LinePanelProps) {
  const [tab, setTab] = useState<"stations" | "trains">("stations");
  // Inactive trains are hidden by default; the checkbox reveals them.
  const [showInactive, setShowInactive] = useState(false);

  // A "line" can be several routings sharing a name (e.g. the two Cikarang
  // loops). Merge their stations into one ordered list; termini come from the
  // representative routing the user clicked.
  const line = useMemo(() => {
    const base = LINES.find((l) => l.id === lineId) ?? LINES[0];
    const routings = LINES.filter((l) => l.name === base.name);
    const ids = routings.map((l) => l.id);
    const seen = new Set<string>();
    const stations: string[] = [];
    for (const r of routings) {
      for (const s of r.stations) {
        if (!seen.has(s)) {
          seen.add(s);
          stations.push(s);
        }
      }
    }
    return {
      name: base.name,
      color: base.color,
      ids,
      stations,
      start: STATIONS[base.stations[0]].name,
      end: STATIONS[base.stations[base.stations.length - 1]].name,
    };
  }, [lineId]);

  const trains = useMemo(() => lineTrains(line.ids), [line.ids]);
  const isActive = (t: { startSec: number; endSec: number }) =>
    simSeconds >= t.startSec && simSeconds <= t.endSec;
  const activeCount = useMemo(
    () => trains.filter(isActive).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trains, simSeconds],
  );
  const visibleTrains = showInactive ? trains : trains.filter(isActive);

  return (
    <aside className="absolute right-0 top-0 z-20 flex h-full w-[360px] max-w-[85vw] flex-col border-l border-white/10 bg-[#0f131c]/95 backdrop-blur-md">
      <div className="px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: line.color }} />
              <h2 className="truncate text-lg font-semibold text-white">{line.name}</h2>
            </div>
            <p className="mt-1 truncate text-sm text-white/60">
              {line.start} <span className="text-white/30">↔</span> {line.end}
            </p>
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

        <div className="mt-2.5 flex items-center gap-2 text-sm">
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {activeCount} active
          </span>
          <span className="text-xs text-white/45">
            {line.stations.length} stations · {trains.length} trains
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-white/10 px-3">
        {(["stations", "trains"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium capitalize transition-colors ${
              tab === t
                ? "border-white text-white"
                : "border-transparent text-white/45 hover:text-white/80"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "trains" && (
        <label className="flex cursor-pointer items-center gap-2 border-b border-white/10 px-4 py-2 text-xs text-white/70 transition-colors hover:text-white/90">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="h-3.5 w-3.5 accent-emerald-400"
          />
          Show Inactive Trains
        </label>
      )}

      <div className="flex-1 overflow-y-auto">
        {tab === "stations"
          ? line.stations.map((sid) => {
              const s = STATIONS[sid];
              const serving = LINES_BY_STATION[sid] ?? [];
              return (
                <button
                  key={sid}
                  onClick={() => onSelectStation(sid)}
                  className="flex w-full items-center gap-2 border-b border-white/5 px-4 text-left text-sm text-white/90 transition-colors hover:bg-white/[0.04]"
                  style={{ height: ROW_H }}
                >
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {serving.map((l) => (
                      <span
                        key={l.name}
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: l.color }}
                        title={l.name}
                      />
                    ))}
                  </span>
                </button>
              );
            })
          : visibleTrains.length === 0 ? (
              <p className="px-4 py-6 text-sm text-white/40">
                {trains.length === 0
                  ? "No trains on this line."
                  : "No active trains right now."}
              </p>
            )
          : visibleTrains.map((t) => {
              const active = isActive(t);
              return (
                <button
                  key={t.id}
                  onClick={() => onSelectTrain(t.id)}
                  className="flex w-full flex-col gap-0.5 border-b border-white/5 px-4 py-2 text-left transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-medium text-white">{t.id}</span>
                    <span
                      className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                        active ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-white/40"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-400" : "bg-white/40"}`}
                      />
                      {active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-white/70">
                    <span className="truncate">{t.startStation}</span>
                    <span className="font-mono tabular-nums text-white/45">
                      {formatClock(t.startSec)}
                    </span>
                    <span className="text-white/30">→</span>
                    <span className="truncate">{t.endStation}</span>
                    <span className="font-mono tabular-nums text-white/45">
                      {formatClock(t.endSec)}
                    </span>
                  </div>
                </button>
              );
            })}
      </div>
    </aside>
  );
}
