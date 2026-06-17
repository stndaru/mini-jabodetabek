import { useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff, Pause, Play, Radio, Train } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LINES } from "@/data/krl";
import { DAY_START, DAY_END } from "@/lib/simulation";

const SPEEDS = [1, 10, 30, 60];

interface OverlayProps {
  simSeconds: number;
  trainCount: number;
  speed: number;
  playing: boolean;
  visibleLines: Set<string> | null;
  onSpeed: (s: number) => void;
  onTogglePlay: () => void;
  onToggleLine: (ids: string[]) => void;
  /** Open the line detail sidebar for a clicked legend row. */
  onSelectLine: (lineId: string) => void;
  onSeek: (seconds: number) => void;
  onLive: () => void;
}

// Lines sharing a name (e.g. the two Cikarang loop routings) form one legend row.
const LINE_GROUPS: { name: string; color: string; ids: string[] }[] = [];
for (const line of LINES) {
  const g = LINE_GROUPS.find((x) => x.name === line.name);
  if (g) g.ids.push(line.id);
  else LINE_GROUPS.push({ name: line.name, color: line.color, ids: [line.id] });
}

function formatClock(s: number): string {
  const total = Math.floor(s);
  const hh = String(Math.floor(total / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor(total / 60) % 60).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function Overlay({
  simSeconds,
  trainCount,
  speed,
  playing,
  visibleLines,
  onSpeed,
  onTogglePlay,
  onToggleLine,
  onSelectLine,
  onSeek,
  onLive,
}: OverlayProps) {
  // Time card starts expanded, lines list starts collapsed.
  const [timeOpen, setTimeOpen] = useState(true);
  const [linesOpen, setLinesOpen] = useState(false);

  return (
    // Mobile: a full-width column (lines above the time card). Desktop: the
    // wrapper dissolves (md:contents) so each card takes its own corner. The
    // bottom padding adds the device safe-area inset so the cards clear the
    // Android/iOS system navigation bar instead of sitting under it.
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 p-3 pb-[calc(0.75rem_+_env(safe-area-inset-bottom))] md:contents md:p-0">
      {/* Frosted control panel: title, clock, time slider, playback */}
      <div className="pointer-events-auto order-2 w-full select-none rounded-2xl border border-white/10 bg-white/10 shadow-xl backdrop-blur-md md:absolute md:left-4 md:top-4 md:order-none md:w-72">
        <button
          onClick={() => setTimeOpen((o) => !o)}
          aria-expanded={timeOpen}
          className={`flex w-full items-center justify-between gap-2 px-4 pt-4 text-left ${
            timeOpen ? "pb-2" : "pb-4"
          }`}
        >
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white drop-shadow">
              Mini Jabodetabek 3D
            </h1>
            <p className="text-xs text-white/60">KRL Commuter Line — schedule simulation</p>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-white/60 transition-transform ${
              timeOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {timeOpen && (
          <div className="px-4 pb-4">
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tabular-nums text-white drop-shadow">
                {formatClock(simSeconds)}
              </span>
              <span className="flex items-center gap-1 text-xs text-white/70">
                <Train className="h-3.5 w-3.5" /> {trainCount} trains
              </span>
            </div>

            {/* Time scrubber — drag to travel through the day */}
            <input
              type="range"
              min={DAY_START}
              max={DAY_END}
              step={30}
              value={Math.floor(simSeconds)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Time of day"
              className="time-slider mt-3 w-full"
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-white/40">
              <span>03:00</span>
              <span>15:00</span>
              <span>02:59</span>
            </div>

            {/* Playback controls */}
            <div className="mt-3 flex items-center gap-1">
              <Button size="icon" variant="ghost" onClick={onTogglePlay} aria-label={playing ? "Pause" : "Play"}>
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </Button>
              <div className="flex items-center gap-1">
                {SPEEDS.map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant={speed === s ? "active" : "ghost"}
                    onClick={() => onSpeed(s)}
                  >
                    {s}×
                  </Button>
                ))}
              </div>
            </div>

            {/* Jump to real time and run live at 1× */}
            <button
              onClick={onLive}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-emerald-200 transition-colors hover:bg-emerald-500/25"
            >
              <Radio className="h-3.5 w-3.5" />
              Simulate Live Tracking
            </button>
          </div>
        )}
      </div>

      {/* Line legend / toggles — collapsible, collapsed by default */}
      <div className="pointer-events-auto order-1 w-full rounded-2xl border border-white/10 bg-white/10 shadow-xl backdrop-blur-md md:absolute md:bottom-4 md:left-4 md:top-auto md:order-none md:w-72">
        <button
          onClick={() => setLinesOpen((o) => !o)}
          aria-expanded={linesOpen}
          className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-white/50 transition-colors hover:text-white/80"
        >
          Lines
          <ChevronDown
            className={`h-4 w-4 transition-transform ${linesOpen ? "rotate-180" : ""}`}
          />
        </button>
        {linesOpen && (
          <div className="flex flex-col gap-0.5 px-2 pb-3">
            {LINE_GROUPS.map((group) => {
              const on = !visibleLines || group.ids.every((id) => visibleLines.has(id));
              return (
                <div
                  key={group.name}
                  className="flex items-center gap-1 rounded transition-colors hover:bg-white/10"
                >
                  {/* Click the row to open the line's detail sidebar. */}
                  <button
                    onClick={() => onSelectLine(group.ids[0])}
                    className={`flex flex-1 items-center gap-2 px-1.5 py-1 text-left text-sm ${
                      on ? "text-white" : "text-white/35"
                    }`}
                  >
                    <span
                      className="h-2.5 w-4 shrink-0 rounded-full"
                      style={{ backgroundColor: group.color, opacity: on ? 1 : 0.3 }}
                    />
                    <span className="flex-1 truncate">{group.name}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/30" />
                  </button>
                  {/* Eye toggles the line's visibility on the map. */}
                  <button
                    onClick={() => onToggleLine(group.ids)}
                    aria-label={on ? `Hide ${group.name}` : `Show ${group.name}`}
                    title={on ? "Hide on map" : "Show on map"}
                    className="shrink-0 rounded p-1.5 text-white/40 transition-colors hover:bg-white/10 hover:text-white/80"
                  >
                    {on ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
