// Build a real KRL timetable from the public KCI API (https://kci.id).
//
//   1. For each hub station, GET /api/krl/schedules to collect every train_id.
//   2. For each unique train_id, GET /api/krl/train-schedule for its ordered
//      stops with estimated times.
//   3. Map KCI station codes to our station ids, assign each trip to the line
//      whose station set it best matches, and record (lineStationIndex, time).
//
// Output: src/data/timetable.json — { trips: [{ id, line, dest, stops:[[idx,sec]] }] }
// The simulation interpolates each train along the line's real track between
// consecutive stops, timed by the real schedule.
//
// Run with:  bun run scripts/build-timetable.ts

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { LINES, STATIONS } from "../src/data/krl.ts";

const BASE = "https://kci.id/api/krl";
const UA = "mini-jabodetabek/1.0";
// Hubs chosen to cover every line in BOTH directions. Terminus-only stations
// (TNG, TPK, RK, KPB) must be included too: a train that *terminates* at a
// station departs from the other end, so without the far terminus as a hub we
// miss that whole direction (e.g. the Tangerang->Duri trains depart from TNG).
const HUBS = [
  "BOO", "JAKK", "NMO", "CTA", "MRI", "DU", "THB", "BKS", "CKR", "SRP", "PSE",
  "JNG", "TNG", "TPK", "RK", "KPB",
];

// For a targeted rebuild (`bun run scripts/build-timetable.ts <line> [<line>…]`)
// we only enumerate trains from hubs on the requested line(s), then merge the
// result into the existing timetable.json — far fewer fetches than a full run.
// Each list is a small set of stations that, together, every train on the line
// passes through. Tangerang trains all call at Grogol, so GRG alone covers both
// directions.
const LINE_HUBS: Record<string, string[]> = {
  bogor: ["BOO", "JAKK", "MRI"],
  nambo: ["NMO", "CTA"],
  cikarang: ["BKS", "CKR", "MRI", "JNG"],
  cikarangpse: ["BKS", "CKR", "PSE", "JNG"],
  rangkasbitung: ["RK", "THB", "SRP"],
  tangerang: ["GRG"],
  tanjungpriok: ["TPK", "JAKK"],
};
const CONCURRENCY = 3; // the API rate-limits; keep this gentle

// KCI station code -> our station id. Codes we don't model (e.g. Matraman,
// BNI City, the Pasar Senen loop) are intentionally absent and get skipped;
// trains still glide along the track between their known stops.
const CODE_TO_ID: Record<string, string> = {
  AC: "ancol", AK: "angke", BJD: "bojonggede", BKS: "bekasi", BKST: "bekasitimur",
  BOI: "bojongindah", BOO: "bogor", BPR: "batuceper", BUA: "buaran", CBN: "cibinong",
  CC: "cicayur", CIT: "cibitung", CJT: "cilejit", CKI: "cikini", CKR: "cikarang",
  CKY: "cikoya", CLT: "cilebut", CSK: "cisauk", CTA: "citayam", CTR: "citeras",
  CUK: "cakung", CW: "cawang", DAR: "daru", DP: "depok", DPB: "depokbaru",
  DRN: "durenkalibata", DU: "duri", GDD: "gondangdia", GRG: "grogol",
  JAKK: "jakartakota", JAY: "jayakarta", JMU: "jurangmangu", JNG: "jatinegara",
  JTK: "jatake", JUA: "juanda", KAT: "karet", KBY: "kebayoran", KDS: "kalideres",
  KLD: "klender", KLDB: "klenderbaru", KPB: "kampungbandan", KRI: "kranji",
  GST: "gangsentiong", KMO: "kemayoran", KMT: "kramat", POK: "pondokjati",
  PSE: "pasarsenen", RJW: "rajawali",
  LNA: "lentengagung", MGB: "manggabesar", MJ: "maja", MRI: "manggarai",
  MTR: "matraman", TLM: "telagamurni", NMO: "nambo", PDJ: "pondokranji",
  PDRG: "pondokrajeg", PI: "poris", PLM: "palmerah", POC: "pondokcina",
  PRP: "parungpanjang", PSG: "pesing", PSM: "pasarminggu", PSMB: "pasarminggubaru",
  RU: "rawabuntu", RW: "rawabuaya", SDM: "sudimara", SRP: "serpong", SUD: "sudirman",
  SUDB: "sudirmanbaru", SW: "sawahbesar", TB: "tambun", TEB: "tebet", TEJ: "tenjo",
  TGS: "tigaraksa", THB: "tanahabang", TKO: "tamankota", TNG: "tangerang",
  TNT: "tanjungbarat", TPK: "tanjungpriok", THI: "tanahtinggi", UI: "univindonesia",
  UP: "univpancasila", RK: "rangkasbitung",
};

// Index of each station within each line, for fast lookup + line assignment.
const LINE_INDEX: Record<string, Map<string, number>> = {};
for (const line of LINES) {
  const m = new Map<string, number>();
  line.stations.forEach((id, i) => m.set(id, i));
  LINE_INDEX[line.id] = m;
}

interface RawStop {
  station_id: string;
  time_est: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url: string, tries = 5): Promise<any> {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
      if (r.ok) return await r.json();
    } catch {
      /* retry */
    }
    await sleep(400 * (i + 1)); // back off on failure / rate-limit
  }
  return null;
}

function toSeconds(hms: string): number {
  const [h, m, s] = hms.split(":").map(Number);
  return h * 3600 + m * 60 + (s || 0);
}

// Run async tasks with a fixed concurrency limit.
async function pool<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

async function main() {
  // Optional CLI args: line ids to rebuild. None => full rebuild of every line.
  const valid = new Set(LINES.map((l) => l.id));
  const targets = process.argv.slice(2).filter((a) => valid.has(a));
  const bad = process.argv.slice(2).filter((a) => !valid.has(a));
  if (bad.length) {
    console.error(`Unknown line id(s): ${bad.join(", ")}`);
    console.error(`Valid: ${[...valid].join(", ")}`);
    process.exit(1);
  }
  const partial = targets.length > 0;
  const targetSet = new Set(targets);

  // Pick hubs: just the requested lines' hubs for a partial run, else all.
  const hubs = partial
    ? [...new Set(targets.flatMap((id) => LINE_HUBS[id] ?? []))]
    : HUBS;
  if (partial) console.log(`Partial rebuild of: ${targets.join(", ")}`);

  // 1. Collect unique train ids across the hub stations.
  console.log(`Collecting train ids from ${hubs.length} hub(s)…`);
  const ids = new Set<string>();
  for (const hub of hubs) {
    const url = `${BASE}/schedules?stationid=${hub}&timefrom=${encodeURIComponent("00:00")}&timeto=${encodeURIComponent("23:59")}`;
    const json = await getJSON(url);
    const rows = json?.data ?? [];
    for (const row of rows) if (row.train_id) ids.add(String(row.train_id));
    console.log(`  ${hub}: ${rows.length} rows, ${ids.size} unique so far`);
  }
  const idList = [...ids];
  console.log(`Fetching ${idList.length} train schedules…`);

  // 2. Fetch each train's full stop list.
  const fetchOne = async (id: string) => {
    const json = await getJSON(`${BASE}/train-schedule?trainid=${encodeURIComponent(id)}`);
    return { id, stops: (json?.data ?? []) as RawStop[] };
  };
  const schedules = await pool(idList, CONCURRENCY, (id) => fetchOne(id));

  // Repair pass: some calls get rate-limited and come back empty. Re-fetch those
  // serially with extra spacing so we don't drop valid trains (e.g. 1289).
  const empties = schedules.map((s, i) => (s.stops.length ? -1 : i)).filter((i) => i >= 0);
  if (empties.length) {
    console.log(`Repairing ${empties.length} empty fetches serially…`);
    for (const i of empties) {
      schedules[i] = await fetchOne(idList[i]);
      await sleep(150);
    }
  }

  // 3. Map to lines and build trips.
  const trips: { id: string; line: string; dest: string; stops: [number, number][] }[] = [];
  let skipped = 0;

  for (const { id, stops } of schedules) {
    if (!stops.length) {
      skipped++;
      continue;
    }
    // Map KCI codes to our station ids (dropping unknown stops), keep order,
    // and make times monotonic across any midnight wrap.
    const mapped: { sid: string; t: number }[] = [];
    let prev = -Infinity;
    for (const s of stops) {
      const sid = CODE_TO_ID[s.station_id];
      let t = toSeconds(s.time_est);
      if (t < prev - 3600) t += 86400; // crossed midnight
      prev = t;
      if (sid) mapped.push({ sid, t });
    }
    if (mapped.length < 2) {
      skipped++;
      continue;
    }

    // Assign to the line whose station set best contains this trip's stops.
    let bestLine = "";
    let bestScore = 0;
    for (const line of LINES) {
      const idx = LINE_INDEX[line.id];
      let score = 0;
      for (const m of mapped) if (idx.has(m.sid)) score++;
      if (score > bestScore) {
        bestScore = score;
        bestLine = line.id;
      }
    }
    if (!bestLine || bestScore < 2) {
      skipped++;
      continue;
    }
    // On a partial rebuild, ignore trains that belong to other lines (a hub may
    // also see trains that only pass through, e.g. at a shared junction).
    if (partial && !targetSet.has(bestLine)) {
      skipped++;
      continue;
    }

    // Keep only stops on the chosen line, as (lineStationIndex, seconds).
    const idx = LINE_INDEX[bestLine];
    const tripStops: [number, number][] = [];
    for (const m of mapped) {
      const i = idx.get(m.sid);
      if (i !== undefined) tripStops.push([i, m.t]);
    }
    if (tripStops.length < 2) {
      skipped++;
      continue;
    }

    const destId = tripStops[tripStops.length - 1][0];
    const dest = STATIONS[LINES.find((l) => l.id === bestLine)!.stations[destId]].name;
    trips.push({ id, line: bestLine, dest, stops: tripStops });
    perLine[bestLine] = (perLine[bestLine] ?? 0) + 1;
  }

  const file = new URL("../src/data/timetable.json", import.meta.url);

  // On a partial rebuild, merge: keep existing trips for untouched lines and
  // replace only the target lines with the freshly fetched ones.
  let finalTrips = trips;
  if (partial && existsSync(file)) {
    const prev = JSON.parse(readFileSync(file, "utf8")).trips as typeof trips;
    const kept = prev.filter((t) => !targetSet.has(t.line));
    finalTrips = [...kept, ...trips];
    console.log(`\nRebuilt ${trips.length} trip(s) for ${targets.join(", ")}; kept ${kept.length} others.`);
  }

  writeFileSync(file, JSON.stringify({ trips: finalTrips }));
  console.log(`\nTotal trips: ${finalTrips.length} (rebuilt this run: ${trips.length}, skipped ${skipped})`);
  const counts: Record<string, number> = {};
  for (const t of finalTrips) counts[t.line] = (counts[t.line] ?? 0) + 1;
  for (const line of LINES) console.log(`  ${line.name}: ${counts[line.id] ?? 0}`);
  console.log(`Wrote ${file.pathname}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
