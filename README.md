# Mini Jabodetabek 3D

A lightweight replica of [Mini Tokyo 3D](https://minitokyo3d.com/) for public
transit in the Greater Jakarta (Jabodetabek) region. It renders the network on a
3D map and animates trains moving along the lines according to a schedule — no
planes, live cameras, or other extras, just trains and stations.

## Scope & roadmap

**Current scope:** the project currently covers only the **KRL Commuter Line**
operated by **KAI Commuter / Kereta Commuter Indonesia (KCI)** — its corridors,
stations, and timetable.

**Planned:** support for other Jabodetabek transit modes is on the roadmap,
including:

- **LRT** — LRT Jakarta and LRT Jabodebek
- **MRT** — MRT Jakarta
- and more over time (e.g. Airport Rail Link / KA Bandara, Transjakarta BRT)

The data model and simulation are being kept generic enough to host multiple
operators and modes, not just KCI.

## Stack

- **Bun** — runtime / package manager
- **Vite + React 19 + TypeScript**
- **TanStack Router** — routing
- **Tailwind CSS v4** + **shadcn-style** UI components
- **MapLibre GL JS** — 3D map (CARTO dark-matter base style, no API key needed)

## How it works

Like Mini Tokyo 3D's timetable mode, train positions are *computed from a schedule*
rather than a live feed (no public real-time KRL position API exists):

1. **Network data** (`src/data/krl.ts`) — the KRL network as 6 lines (Bogor, Nambo,
   Cikarang, Rangkasbitung, Tangerang, Tanjung Priok) over 84 stations with
   real-world coordinates. The Cikarang Line is modelled as its two loop routings.
2. **Track geometry** (`src/data/tracks.json`) — the real rail polyline for each
   line, stitched from **OpenStreetMap** route relations, with every station mapped
   onto its nearest vertex. Built offline by `scripts/build-tracks.ts`.
3. **Timetable** (`src/data/timetable.json`) — the real KAI Commuter schedule
   (~1,145 trips). Each trip is an ordered list of `(station, time)` stops. See
   [Data pipeline](#data-pipeline) for how it's built.
4. **Simulation** (`src/lib/simulation.ts`) — for any clock time, the engine finds
   which leg each active train is on and interpolates its position **along the real
   track geometry** by along-track distance, with ease-in/out at stations.
5. **Map** (`src/components/MapView.tsx`) — draws the lines, stations (with labels),
   and a per-frame-updated GeoJSON source for the moving trains.

### Service day

The clock runs on Jakarta time (WIB) and the simulation loops over a **03:00 →
02:59 (next day)** service window. Post-midnight trains are stored as extended
times (e.g. `25:15`), and the wrap point sits inside the nightly no-train gap so
trains never pop in or out at the loop boundary. On a hard refresh / first open the
app starts in **live tracking** (real current time, 1× speed); a soft refresh keeps
your place.

### Interface

- **Controls** — play/pause, speed (1×–60×), a draggable time scrubber, a
  "Simulate Live Tracking" button, and a collapsible line legend / toggles.
- **Station sidebar** — click a station for the lines it serves and its full
  timetable (with a "show past trains" toggle and "View Station Location").
- **Train sidebar** — open from a train's map popup or a station row: shows the
  train's route, live next-station ETA, active/inactive status, the per-stop
  timetable, and **"Track Live Location"** which makes the camera follow the train
  until you pan/zoom.
- Sidebars can be **minimized** to a chip (mobile-friendly) without losing the
  selection. Interchange stations are highlighted on every line that serves them.

## Data pipeline

The network, track geometry, and timetable are **baked into `src/data/` as static
JSON** — the app ships them and makes no network calls for transit data at runtime
(it only loads the MapLibre base map). Regenerate them with these scripts:

| Script | Source | Output |
|--------|--------|--------|
| `scripts/build-tracks.ts` | OpenStreetMap route relations | `src/data/tracks.json` |
| `scripts/build-timetable.ts` | KCI public API (`kci.id`) | `src/data/timetable.json` |
| `scripts/build-timetable-pdf.ts` | KAI Commuter PDF (offline fallback) | `src/data/timetable.json` |

The committed timetable is built from the **official KAI Commuter PDF**
(`reference/*-feb-2026.txt`, transcribed from "Jadwal Commuter Line Jabodetabek")
for the five linear lines, plus **API-derived** trips for the Cikarang loop (which
can't be parsed positionally from the PDF). The API builder
(`scripts/build-timetable.ts`) is the alternative when `kci.id` is reachable. See
[`reference/README.md`](reference/README.md) for details.

## Data caveats

This is a **schedule-faithful digital twin**, not a real-time tracker:

- Train positions are *interpolated from the published timetable*, not live GPS —
  there is no public real-time KRL position feed.
- Times reflect the **Feb 2026** KAI Commuter schedule and won't track day-to-day
  delays, cancellations, or schedule revisions.
- Track geometry follows OSM route relations; station coordinates are snapped to the
  nearest track vertex, so a dot may sit a few metres off the physical platform.

## Run

```bash
bun install
bun run dev      # http://localhost:5173
bun run build    # production build into dist/
```
