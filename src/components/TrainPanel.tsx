import { useEffect, useMemo, useRef } from "react";
import { ArrowLeft, ChevronsRight, LocateFixed, X } from "lucide-react";
import { trainDetail } from "@/lib/simulation";

interface TrainPanelProps {
  trainId: string;
  simSeconds: number;
  onClose: () => void;
  /** Collapse the panel to a chip without losing the selection. */
  onMinimize: () => void;
  /** Go back to the station view this train was opened from (if any). */
  onBack?: () => void;
  /** Whether the camera is currently following this train. */
  following: boolean;
  /** Start/stop the camera following this train's live position. */
  onToggleFollow: () => void;
}

const ROW_H = 34; // px, fixed so we can scroll to "now"

function formatClock(s: number): string {
  const total = Math.floor(s);
  const hh = String(Math.floor(total / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor(total / 60) % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

// Whole minutes until a future time; "now" when it's essentially arriving.
function untilLabel(timeSec: number, now: number): string {
  const mins = Math.round((timeSec - now) / 60);
  return mins <= 0 ? "now" : `${mins} min`;
}

export function TrainPanel({
  trainId,
  simSeconds,
  onClose,
  onMinimize,
  onBack,
  following,
  onToggleFollow,
}: TrainPanelProps) {
  const train = useMemo(() => trainDetail(trainId), [trainId]);

  // First stop the train hasn't reached yet = its next station.
  const nextIdx = useMemo(
    () => (train ? train.stops.findIndex((s) => s.timeSec > simSeconds) : -1),
    [train, simSeconds],
  );
  const next = nextIdx >= 0 && train ? train.stops[nextIdx] : null;

  // The train is "active" (on the map) only while its trip is running — between
  // its first departure and its final arrival.
  const active =
    !!train &&
    simSeconds >= train.stops[0].timeSec &&
    simSeconds <= train.stops[train.stops.length - 1].timeSec;

  // Scroll the timetable to the next station when the train (or its progress) opens.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = nextIdx > 0 ? Math.max(0, nextIdx * ROW_H - 80) : 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trainId]);

  if (!train) {
    return (
      <aside className="absolute right-0 top-0 z-20 flex h-full w-[360px] max-w-[85vw] flex-col border-l border-white/10 bg-[#0f131c]/95 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-4">
          <h2 className="text-lg font-semibold text-white">Train {trainId}</h2>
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
        <p className="px-4 text-sm text-white/40">No schedule for this train.</p>
      </aside>
    );
  }

  return (
    <aside className="absolute right-0 top-0 z-20 flex h-full w-[360px] max-w-[85vw] flex-col border-l border-white/10 bg-[#0f131c]/95 backdrop-blur-md">
      <div className="px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                onClick={onBack}
                aria-label="Back"
                className="-ml-1 rounded-md p-1 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wide text-white/40">
                Train
              </div>
              <h2 className="font-mono text-2xl font-bold leading-tight text-white">{train.id}</h2>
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

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1.5 rounded-full bg-white/5 px-2 py-0.5 text-xs text-white/80">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: train.color }} />
            {train.lineName}
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
              active
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-white/5 text-white/45"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${active ? "bg-emerald-400" : "bg-white/40"}`}
            />
            {active ? "Active" : "Inactive"}
          </span>
        </div>

        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-white/40">From</dt>
          <dd className="text-white/90">{train.origin}</dd>
          <dt className="text-white/40">To</dt>
          <dd className="font-medium text-white">{train.destination}</dd>
          <dt className="text-white/40">Next</dt>
          <dd className="text-white/90">
            {next ? (
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium text-white">{next.stationName}</span>
                <span className="font-mono tabular-nums text-white/70">
                  {formatClock(next.timeSec)}
                </span>
                {active && (
                  <span className="text-xs text-emerald-300/90">
                    in {untilLabel(next.timeSec, simSeconds)}
                  </span>
                )}
              </span>
            ) : (
              <span className="text-white/40">Completed</span>
            )}
          </dd>
        </dl>
      </div>

      <div className="px-4 pb-3">
        <button
          onClick={onToggleFollow}
          disabled={!active}
          className={`flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
            !active
              ? "cursor-not-allowed bg-white/5 text-white/30"
              : following
                ? "bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                : "bg-white/10 text-white hover:bg-white/15"
          }`}
        >
          <LocateFixed className={`h-4 w-4 ${active && following ? "animate-pulse" : ""}`} />
          {following ? "Tracking Live Location" : "Track Live Location"}
        </button>
        {!active ? (
          <p className="mt-1.5 text-xs text-white/40">
            This train isn’t active right now, so it isn’t on the map.
          </p>
        ) : (
          following && (
            <p className="mt-1.5 text-xs text-white/40">
              Following the train — pan or zoom the map to stop.
            </p>
          )
        )}
      </div>

      <div className="flex items-center gap-2 border-y border-white/10 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/40">
        <span className="w-12 shrink-0">Time</span>
        <span className="flex-1">Station</span>
        <span className="w-16 shrink-0 text-right">ETA</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {train.stops.map((s, i) => {
          const passed = s.timeSec <= simSeconds;
          const isNext = i === nextIdx;
          return (
            <div
              key={`${s.stationId}-${i}`}
              className={`flex items-center gap-2 border-b border-white/5 px-4 text-sm ${
                passed ? "text-white/25" : "text-white/90"
              } ${isNext ? "bg-white/[0.04]" : ""}`}
              style={{ height: ROW_H }}
            >
              <span className="w-12 shrink-0 font-mono tabular-nums">{formatClock(s.timeSec)}</span>
              <span className="flex flex-1 items-center gap-2 truncate">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: train.color, opacity: passed ? 0.35 : 1 }}
                />
                <span className="truncate" title={s.stationName}>
                  {s.stationName}
                </span>
              </span>
              <span className="w-16 shrink-0 text-right font-mono text-xs tabular-nums text-emerald-300/90">
                {active && !passed ? untilLabel(s.timeSec, simSeconds) : ""}
              </span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
