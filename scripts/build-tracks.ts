// Build real KRL track geometry from OpenStreetMap route relations.
//
// KAI Commuter's lines are mapped in OSM as ordered `route` relations whose
// member ways trace the exact track. That is far more reliable than routing a
// path across loose rail vertices (which weaves between parallel tracks and
// averages in the wrong lines through central Jakarta). So for each of our
// lines we take the matching relation, stitch its ways into one polyline, and
// map each station onto it.
//
// The two Cikarang variants point at the full-loop relations; we keep only the
// outbound half (Cikarang -> Kampung Bandan) by mapping stations monotonically
// along the loop, which also resolves the "station appears twice" ambiguity.
//
// Output: src/data/tracks.json — per line, the polyline coords plus the vertex
// index of every station. Run with:  bun run scripts/build-tracks.ts

import { writeFileSync } from "node:fs";
import { LINES, STATIONS } from "../src/data/krl.ts";

const BBOX = "-6.62,106.15,-6.06,107.22"; // for resolving station coords
const SIMPLIFY_TOL = 5; // metres; light cleanup of dense relation geometry

// Our line id -> OSM route relation id.
const RELATION: Record<string, number> = {
  bogor: 16877210, // Lin Bogor: Jakarta Kota -> Bogor
  nambo: 16877211, // Lin Bogor: Jakarta Kota -> Nambo
  cikarang: 15094545, // Lingkar Cikarang via Manggarai (outbound half)
  cikarangpse: 2922163, // Lingkar Cikarang via Pasar Senen (outbound half)
  rangkasbitung: 15094546, // Lin Rangkasbitung: Tanah Abang -> Rangkasbitung
  tangerang: 17193463, // Lin Tangerang: Duri -> Tangerang
  tanjungpriok: 17193008, // Lin Tanjung Priuk: Jakarta Kota -> Tanjung Priuk
};

type LngLat = [number, number];

function haversine(a: LngLat, b: LngLat): number {
  const R = 6371000;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const lat1 = (a[1] * Math.PI) / 180;
  const lat2 = (b[1] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function perpDist(p: LngLat, a: LngLat, b: LngLat): number {
  const mLat = 111320;
  const mLng = 111320 * Math.cos((a[1] * Math.PI) / 180);
  const bx = (b[0] - a[0]) * mLng, by = (b[1] - a[1]) * mLat;
  const px = (p[0] - a[0]) * mLng, py = (p[1] - a[1]) * mLat;
  const len2 = bx * bx + by * by;
  if (len2 === 0) return Math.hypot(px, py);
  let t = (px * bx + py * by) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - t * bx, py - t * by);
}

function dpSimplify(pts: LngLat[], tol: number): LngLat[] {
  if (pts.length < 3) return pts.slice();
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(pts[i], pts[s], pts[e]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tol && idx !== -1) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// Stitch relation member ways (each a list of points) into one polyline by
// matching endpoints, flipping ways as needed.
function stitch(ways: LngLat[][]): LngLat[] {
  const segs = ways.filter((w) => w.length >= 2);
  if (!segs.length) return [];
  const line = segs[0].slice();
  for (let k = 1; k < segs.length; k++) {
    const w = segs[k];
    const end = line[line.length - 1];
    const dFwd = haversine(end, w[0]);
    const dRev = haversine(end, w[w.length - 1]);
    const oriented = dRev < dFwd ? [...w].reverse() : w;
    // Skip a duplicated shared node at the joint.
    const startAt = haversine(end, oriented[0]) < 1 ? 1 : 0;
    for (let i = startAt; i < oriented.length; i++) line.push(oriented[i]);
  }
  return line;
}

async function overpass(query: string): Promise<any> {
  const eps = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ];
  for (const url of eps) {
    try {
      const r = await fetch(url, {
        method: "POST",
        body: "data=" + encodeURIComponent(query),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "mini-jabodetabek/1.0 (KRL track builder)",
          Accept: "application/json",
        },
      });
      if (r.ok) return await r.json();
      console.log(`  ${url} -> HTTP ${r.status}, trying next…`);
    } catch (err) {
      console.log(`  ${url} -> ${(err as Error).message}, trying next…`);
    }
  }
  throw new Error("All Overpass endpoints failed");
}

async function main() {
  const relIds = [...new Set(Object.values(RELATION))].join(",");
  const query = `[out:json][timeout:180];
rel(id:${relIds});
out geom;
node["railway"~"^(station|halt)$"]["name"](${BBOX});
out;`;

  console.log("Querying Overpass for route relations + stations…");
  const data = await overpass(query);

  // Relation polylines (stitched), and OSM stations by normalised name.
  const relPoly = new Map<number, LngLat[]>();
  const norm = (s: string) =>
    s.toLowerCase().replace(/stasiun/g, "").replace(/[^a-z0-9]/g, "");
  const osmByName = new Map<string, LngLat[]>();

  for (const el of data.elements ?? []) {
    if (el.type === "relation") {
      const ways: LngLat[][] = (el.members ?? [])
        .filter(
          (m: any) =>
            m.type === "way" && m.geometry && !/platform|stop/.test(m.role ?? ""),
        )
        .map((m: any) => m.geometry.map((g: any) => [g.lon, g.lat] as LngLat));
      // Keep the dense relation vertices: stations snap to the nearest vertex,
      // so simplifying away the vertices on long straights would leave a station
      // mid-segment with no nearby vertex to anchor to.
      relPoly.set(el.id, stitch(ways));
    } else if (el.type === "node" && el.tags?.name) {
      const r = el.tags.railway;
      if (r === "station" || r === "halt") {
        const key = norm(el.tags.name);
        (osmByName.get(key) ?? osmByName.set(key, []).get(key)!).push([el.lon, el.lat]);
      }
    }
  }

  // Resolve each station to its real OSM position (hand coords are only seeds).
  // A few stations are named differently in OSM, so map them explicitly.
  const ALIAS: Record<string, string> = {
    tanjungpriok: "tanjungpriuk",
    telagamurni: "metlandtelagamurni",
    sudirmanbaru: "bnicity",
  };
  const stationCoord = (id: string): LngLat => {
    const seed = STATIONS[id].coord;
    const cands = osmByName.get(ALIAS[id] ?? norm(STATIONS[id].name));
    if (cands && cands.length === 1) return cands[0];
    if (cands && cands.length > 1)
      return cands.reduce((a, b) => (haversine(b, seed) < haversine(a, seed) ? b : a));
    return seed;
  };

  const out: Record<string, { coords: LngLat[]; stationIndex: number[] }> = {};

  for (const line of LINES) {
    let poly = relPoly.get(RELATION[line.id]);
    if (!poly || poly.length < 2) {
      console.log(`${line.name}: relation missing, skipped`);
      continue;
    }

    const firstC = stationCoord(line.stations[0]);
    const isLoop = haversine(poly[0], poly[poly.length - 1]) < 800;
    // Orient non-loop lines so they start at our first station. (Loops keep the
    // relation's order, which determines the via-Manggarai/Pasar-Senen side.)
    if (!isLoop && haversine(firstC, poly[0]) > haversine(firstC, poly[poly.length - 1])) {
      poly = [...poly].reverse();
    }

    // Map each station to its nearest polyline vertex. Non-loop lines scan the
    // whole polyline (most accurate). Loops scan forward within a bounded window
    // so station 0 anchors to the start instead of snapping to the loop's close.
    const window = Math.floor(poly.length * 0.4);
    const stationVtx: number[] = [];
    let prev = 0;
    let worst = 0;
    let worstId = "";
    for (const sid of line.stations) {
      const sc = stationCoord(sid);
      let bestI = prev, bestD = Infinity;
      const lo = isLoop ? prev : 0;
      const hi = isLoop ? Math.min(poly.length, prev + window) : poly.length;
      for (let i = lo; i < hi; i++) {
        const d = haversine(sc, poly[i]);
        if (d < bestD) {
          bestD = d;
          bestI = i;
        }
      }
      stationVtx.push(bestI);
      prev = bestI;
      if (bestD > worst) {
        worst = bestD;
        worstId = sid;
      }
    }

    // Keep only the slice our stations span (the outbound half for loops).
    const a = stationVtx[0];
    const b = stationVtx[stationVtx.length - 1];
    const coords = poly.slice(a, b + 1);
    const stationIndex = stationVtx.map((v) => v - a);

    out[line.id] = { coords, stationIndex };
    console.log(
      `${line.name}: ${coords.length} points, ${line.stations.length} stations` +
        `, worst fit ${Math.round(worst)}m (${worstId})`,
    );
  }

  const file = new URL("../src/data/tracks.json", import.meta.url);
  writeFileSync(file, JSON.stringify(out));
  console.log(`Wrote ${file.pathname}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
