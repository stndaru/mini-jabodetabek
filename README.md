# Mini Jabodetabek 3D

A lightweight replica of [Mini Tokyo 3D](https://minitokyo3d.com/) for the
**KRL Commuter Line** in the Greater Jakarta (Jabodetabek) region. It renders the
KRL network on a 3D map and animates trains moving along the lines according to a
schedule — no planes, live cameras, or other extras, just trains and stations.

## Stack

- **Bun** — runtime / package manager
- **Vite + React 19 + TypeScript**
- **TanStack Router** — routing
- **Tailwind CSS v4** + **shadcn-style** UI components
- **MapLibre GL JS** — 3D map (CARTO dark-matter base style, no API key needed)

## How it works

Like Mini Tokyo 3D's timetable mode, train positions are *computed from a schedule*
rather than a live feed (no public real-time KRL position API exists):

1. **Network data** (`src/data/krl.ts`) — 5 KRL corridors, ~80 stations with
   approximate real-world coordinates. Each line is a linear corridor; trains run
   out-and-back along it.
2. **Simulation** (`src/lib/simulation.ts`) — for each line a timing plan is built
   from real inter-station distance (haversine) and an average speed, plus station
   dwell time. Trains depart each terminus at a fixed headway across the 04:00–24:00
   operating window. For any clock time, the engine finds which leg each active train
   is on and interpolates its position along the line with ease-in/out at stations.
3. **Map** (`src/components/MapView.tsx`) — draws the lines, stations (with labels),
   and a per-frame-updated GeoJSON source for the moving trains. Click a station or
   train for details; toggle lines in the legend.

The clock runs on Jakarta time (WIB). Use the controls to play/pause and change the
speed (1×–60×).

## Data caveats

This is a **schedule-faithful digital twin**, not a real-time tracker:

- Station coordinates are hand-curated approximations (not survey-grade).
- Tracks are drawn as straight segments between stations, not the true rail geometry.
- The timetable is **synthetic but plausible** (regular headways, distance-based
  travel times) — it is *not* KAI Commuter's actual published schedule.

To make it more accurate, replace the coordinates with OpenStreetMap rail/station
geometry (Overpass API) and feed in the real "Jadwal KRL Jabodetabek" timetable
(e.g. converted to GTFS).

## Run

```bash
bun install
bun run dev      # http://localhost:5173
bun run build    # production build into dist/
```
