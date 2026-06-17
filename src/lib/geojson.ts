// Turn the static KRL network into GeoJSON sources for MapLibre.
import { LINES, STATIONS } from "@/data/krl";
import { TRACKS, SNAPPED_STATIONS } from "@/data/tracks";
import type { Train } from "@/lib/simulation";

type FC = GeoJSON.FeatureCollection;

// One LineString per line, following the real OSM rail geometry.
export function linesGeoJSON(): FC {
  // Feature order = paint order: later features sit on top. Draw the Bogor Line
  // last so its red trunk shows above the Nambo Line (orange) along the long
  // Jakarta Kota–Citayam section they share.
  const ordered = [...LINES].sort(
    (a, b) => Number(a.id === "bogor") - Number(b.id === "bogor"),
  );
  return {
    type: "FeatureCollection",
    features: ordered.map((line) => ({
      type: "Feature",
      properties: { id: line.id, name: line.name, color: line.color },
      geometry: {
        type: "LineString",
        coordinates: TRACKS[line.id]?.coords ?? line.stations.map((id) => STATIONS[id].coord),
      },
    })),
  };
}

// One dot per (line, station): each line gets a marker sitting exactly on its
// own track at the station, since interchange stations land on slightly
// different vertices per line. Every dot for a station shares its `id`, so
// clicking any of them opens the same station sidebar. The name label is
// emitted only once per station to avoid stacked duplicate labels.
export function stationsGeoJSON(): FC {
  const labeled = new Set<string>();
  const features: GeoJSON.Feature[] = [];
  for (const line of LINES) {
    const t = TRACKS[line.id];
    line.stations.forEach((id, k) => {
      const s = STATIONS[id];
      const coord = t ? t.coords[t.stationIndex[k]] : SNAPPED_STATIONS[id] ?? s.coord;
      const properties: Record<string, unknown> = { id: s.id };
      if (!labeled.has(id)) {
        labeled.add(id);
        properties.name = s.name;
      }
      features.push({
        type: "Feature",
        properties,
        geometry: { type: "Point", coordinates: coord },
      });
    });
  }
  return { type: "FeatureCollection", features };
}

export function trainsGeoJSON(trains: Train[]): FC {
  return {
    type: "FeatureCollection",
    features: trains.map((t) => ({
      type: "Feature",
      properties: {
        id: t.id,
        lineId: t.lineId,
        color: t.color,
        bearing: t.bearing,
        origin: t.origin,
        destination: t.destination,
        atStation: t.atStation,
      },
      geometry: { type: "Point", coordinates: t.coord },
    })),
  };
}
