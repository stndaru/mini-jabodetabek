import { useMemo, useState } from "react";
import { MapPin, Search, Train, X } from "lucide-react";
import { STATIONS } from "@/data/krl";
import { allTrains } from "@/lib/simulation";

interface SearchBoxProps {
  /** Open a station's detail (replaces sidebar content). */
  onSelectStation: (stationId: string) => void;
  /** Open a train's detail (replaces sidebar content). */
  onSelectTrain: (trainId: string) => void;
}

const MAX_PER_GROUP = 8;

export function SearchBox({ onSelectStation, onSelectTrain }: SearchBoxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const trains = useMemo(() => allTrains(), []);
  const stations = useMemo(() => Object.values(STATIONS), []);

  const q = query.trim().toLowerCase();
  const stationHits = q
    ? stations.filter((s) => s.name.toLowerCase().includes(q)).slice(0, MAX_PER_GROUP)
    : [];
  const trainHits = q
    ? trains.filter((t) => t.id.toLowerCase().includes(q)).slice(0, MAX_PER_GROUP)
    : [];

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  // Collapsed: just the icon (rightmost control in the top-right cluster).
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Search"
        title="Search trains & stations"
        className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#0f131c]/95 text-white/70 shadow-xl backdrop-blur-md transition-colors hover:text-white"
      >
        <Search className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div className="pointer-events-auto relative">
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0f131c]/95 px-3 shadow-xl backdrop-blur-md">
        <Search className="h-4 w-4 shrink-0 text-white/50" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search train ID or station…"
          className="h-9 w-44 bg-transparent text-sm text-white placeholder:text-white/35 focus:outline-none sm:w-56"
        />
        <button
          onClick={close}
          aria-label="Close search"
          className="shrink-0 rounded-full p-1 text-white/50 transition-colors hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {q && (
        <div className="absolute right-0 top-full mt-2 max-h-[60vh] w-[min(85vw,320px)] overflow-y-auto rounded-xl border border-white/10 bg-[#0f131c]/95 p-1 shadow-2xl backdrop-blur-md">
          {stationHits.length === 0 && trainHits.length === 0 && (
            <p className="px-3 py-3 text-sm text-white/40">No matches.</p>
          )}

          {stationHits.length > 0 && (
            <>
              <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-white/35">
                Stations
              </p>
              {stationHits.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    onSelectStation(s.id);
                    close();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-white/90 transition-colors hover:bg-white/10"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-white/50" />
                  <span className="truncate">{s.name}</span>
                </button>
              ))}
            </>
          )}

          {trainHits.length > 0 && (
            <>
              <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-white/35">
                Trains
              </p>
              {trainHits.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    onSelectTrain(t.id);
                    close();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/10"
                >
                  <Train className="h-3.5 w-3.5 shrink-0 text-white/50" />
                  <span className="font-mono text-sm text-white">{t.id}</span>
                  <span className="truncate text-xs text-white/45">
                    {t.lineName} · {t.origin} → {t.destination}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
