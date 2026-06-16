// Real KRL track geometry, generated from OpenStreetMap by
// scripts/build-tracks.ts. Each line stores the full polyline plus the vertex
// index of every station along it. Re-run the script to refresh.
import raw from "./tracks.json";
import { LINES } from "./krl";

export interface Track {
  coords: [number, number][]; // [lng, lat] following the real rails
  stationIndex: number[]; // index into coords for each station, in line order
}

export const TRACKS = raw as unknown as Record<string, Track>;

// Station positions snapped onto the track (first line that contains each
// station wins), so markers sit exactly on the drawn line.
export const SNAPPED_STATIONS: Record<string, [number, number]> = {};
for (const line of LINES) {
  const t = TRACKS[line.id];
  if (!t) continue;
  line.stations.forEach((id, k) => {
    if (!(id in SNAPPED_STATIONS)) SNAPPED_STATIONS[id] = t.coords[t.stationIndex[k]];
  });
}
