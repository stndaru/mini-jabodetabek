// Build the KRL timetable from the official KAI Commuter PDF, offline.
//
// The KCI API is rate-limited, sometimes hangs, and its station-code list has
// gaps. The "Jadwal Commuter Line Jabodetabek - Februari 2026" PDF is the
// authoritative source, transcribed verbatim into reference/*-feb-2026.txt and
// baked straight into src/data/timetable.json here — no network.
//
// Coverage: every line whose PDF page is a plain linear corridor parses cleanly
// (origin->destination is a contiguous, all-stops run, so the row's times align
// to stations by position):
//     bogor, nambo, rangkasbitung, tangerang, tanjungpriok
// The Cikarang/Bekasi LOOP (PDF pages 5-8) is NOT positionally parseable from the
// flattened text (looping corridor + "Full Racket" coupled services), so those
// two lines keep their existing API-derived trips. See reference/README.md.
//
// Run with:  bun run scripts/build-timetable-pdf.ts

import { readFileSync, writeFileSync } from "node:fs";
import { LINES, STATIONS } from "../src/data/krl.ts";

// RELASI abbreviation (origin/destination label) -> KCI station code.
const RELASI_CODE: Record<string, string> = {
  Dp: "DP", Jakk: "JAKK", Boo: "BOO", Mri: "MRI", Nmo: "NMO", Bjd: "BJD", Clt: "CLT",
  Tng: "TNG", Du: "DU", Rk: "RK", Thb: "THB", Prp: "PRP", Tgs: "TGS", Srp: "SRP", Tpk: "TPK",
};

// KCI station code -> our station id (GMR/Gambir is a non-KRL pass-through: it
// shows as "Ls" in the PDF and maps to nothing, but still occupies a column).
const CODE_TO_ID: Record<string, string> = {
  JAKK: "jakartakota", JAY: "jayakarta", MGB: "manggabesar", SW: "sawahbesar", JUA: "juanda",
  GDD: "gondangdia", CKI: "cikini", MRI: "manggarai", TEB: "tebet", CW: "cawang",
  DRN: "durenkalibata", PSMB: "pasarminggubaru", PSM: "pasarminggu", TNT: "tanjungbarat",
  LNA: "lentengagung", UP: "univpancasila", UI: "univindonesia", POC: "pondokcina",
  DPB: "depokbaru", DP: "depok", CTA: "citayam", BJD: "bojonggede", CLT: "cilebut", BOO: "bogor",
  PDRG: "pondokrajeg", CBN: "cibinong", NMO: "nambo",
  THB: "tanahabang", PLM: "palmerah", KBY: "kebayoran", PDJ: "pondokranji", JMU: "jurangmangu",
  SDM: "sudimara", RU: "rawabuntu", SRP: "serpong", CSK: "cisauk", CC: "cicayur", JTK: "jatake",
  PRP: "parungpanjang", CJT: "cilejit", DAR: "daru", TEJ: "tenjo", TGS: "tigaraksa", CKY: "cikoya",
  MJ: "maja", CTR: "citeras", RK: "rangkasbitung",
  DU: "duri", GRG: "grogol", PSG: "pesing", TKO: "tamankota", BOI: "bojongindah", RW: "rawabuaya",
  KDS: "kalideres", PI: "poris", BPR: "batuceper", THI: "tanahtinggi", TNG: "tangerang",
  KPB: "kampungbandan", AC: "ancol", TPK: "tanjungpriok",
  GMR: "", // Gambir — not a KRL stop; placeholder so column alignment holds.
};

// Each linear line's KCI code sequence in OUR station order (krl.ts), with a GMR
// placeholder inserted where the PDF prints "Ls". A train's value run maps onto a
// contiguous slice of this between its RELASI origin and destination.
const LINE_CODES: Record<string, string[]> = {
  bogor: ["JAKK", "JAY", "MGB", "SW", "JUA", "GMR", "GDD", "CKI", "MRI", "TEB", "CW", "DRN",
    "PSMB", "PSM", "TNT", "LNA", "UP", "UI", "POC", "DPB", "DP", "CTA", "BJD", "CLT", "BOO"],
  nambo: ["JAKK", "JAY", "MGB", "SW", "JUA", "GMR", "GDD", "CKI", "MRI", "TEB", "CW", "DRN",
    "PSMB", "PSM", "TNT", "LNA", "UP", "UI", "POC", "DPB", "DP", "CTA", "PDRG", "CBN", "NMO"],
  rangkasbitung: ["THB", "PLM", "KBY", "PDJ", "JMU", "SDM", "RU", "SRP", "CSK", "CC", "JTK",
    "PRP", "CJT", "DAR", "TEJ", "TGS", "CKY", "MJ", "CTR", "RK"],
  tangerang: ["DU", "GRG", "PSG", "TKO", "BOI", "RW", "KDS", "PI", "BPR", "THI", "TNG"],
  tanjungpriok: ["JAKK", "KPB", "AC", "TPK"],
};

// Reference file -> candidate lines, in priority order. A row is assigned to the
// first candidate whose codes contain both its origin and destination (so e.g.
// Bogor's shared page splits cleanly: Nmo-* rows hit nambo, the rest bogor).
const SOURCES: { file: string; lines: string[] }[] = [
  { file: "bogor-nambo-feb-2026.txt", lines: ["bogor", "nambo"] },
  { file: "bogor-nambo-2-feb-2026.txt", lines: ["bogor", "nambo"] },
  { file: "bogor-nambo-3-feb-2026.txt", lines: ["bogor", "nambo"] },
  { file: "bogor-nambo-4-feb-2026.txt", lines: ["bogor", "nambo"] },
  { file: "rangkasbitung-feb-2026.txt", lines: ["rangkasbitung"] },
  { file: "tangerang-feb-2026.txt", lines: ["tangerang"] },
  { file: "tanjungpriok-feb-2026.txt", lines: ["tanjungpriok"] },
];

const PDF_LINES = new Set(SOURCES.flatMap((s) => s.lines));

interface Trip {
  id: string;
  line: string;
  dest: string;
  stops: [number, number][];
}

const lineById = Object.fromEntries(LINES.map((l) => [l.id, l]));
const toSec = (hms: string) => {
  const [h, m] = hms.split(":").map(Number);
  return h * 3600 + m * 60;
};
const isRelasi = (t: string) => /^[A-Z][a-z]+(-[A-Z][a-z]+)+$/.test(t);

let skipped = 0;
const mismatches: string[] = [];

function parseFile(file: string, candidates: string[]): Trip[] {
  const url = new URL(`../reference/${file}`, import.meta.url);
  const trips: Trip[] = [];
  for (const raw of readFileSync(url, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const tok = line.split(/\s+/);

    const ri = tok.findIndex(isRelasi);
    if (ri < 1) continue;
    const nomor = tok[ri - 1];
    const rel = tok[ri].split("-");
    const oCode = RELASI_CODE[rel[0]];
    const dCode = RELASI_CODE[rel[rel.length - 1]];
    if (!oCode || !dCode) continue;

    // Contiguous run of time / "Ls" tokens after the RELASI = the station values.
    const values: string[] = [];
    for (let i = ri + 1; i < tok.length; i++) {
      if (/^\d{2}:\d{2}$/.test(tok[i]) || tok[i] === "Ls") values.push(tok[i]);
      else break;
    }
    if (values.length < 2) continue;

    // Pick the line whose codes contain both endpoints.
    const lineId = candidates.find((id) => {
      const c = LINE_CODES[id];
      return c.includes(oCode) && c.includes(dCode);
    });
    if (!lineId) { skipped++; continue; }
    const codes = LINE_CODES[lineId];
    const li = lineById[lineId];

    // Walk codes from origin to destination; that ordered slice should line up
    // 1:1 with the row's values (Ls included).
    const oi = codes.indexOf(oCode);
    const di = codes.indexOf(dCode);
    const step = oi < di ? 1 : -1;
    const seq: string[] = [];
    for (let i = oi; ; i += step) {
      seq.push(codes[i]);
      if (i === di) break;
    }
    if (seq.length !== values.length) {
      mismatches.push(`${file}:${nomor} ${tok[ri]} expected ${seq.length} stops, got ${values.length}`);
      skipped++;
      continue;
    }

    const stops: [number, number][] = [];
    let prev = -Infinity;
    for (let k = 0; k < seq.length; k++) {
      const v = values[k];
      if (v === "Ls") continue;
      let sec = toSec(v);
      if (sec < prev - 3600) sec += 86400; // crossed midnight
      prev = sec;
      const sid = CODE_TO_ID[seq[k]];
      if (!sid) continue;
      const idx = li.stations.indexOf(sid);
      if (idx >= 0) stops.push([idx, sec]);
    }
    if (stops.length < 2) { skipped++; continue; }

    const destId = li.stations[stops[stops.length - 1][0]];
    trips.push({ id: nomor, line: lineId, dest: STATIONS[destId].name, stops });
  }
  return trips;
}

function main() {
  const fresh: Trip[] = [];
  const perLine: Record<string, number> = {};
  for (const src of SOURCES) {
    const t = parseFile(src.file, src.lines);
    for (const tr of t) perLine[tr.line] = (perLine[tr.line] ?? 0) + 1;
    fresh.push(...t);
  }

  const file = new URL("../src/data/timetable.json", import.meta.url);
  const prev = JSON.parse(readFileSync(file, "utf8")).trips as Trip[];
  // Keep API-derived trips for lines the PDF can't supply (the Cikarang loop).
  const kept = prev.filter((t) => !PDF_LINES.has(t.line));
  const merged = [...kept, ...fresh];
  writeFileSync(file, JSON.stringify({ trips: merged }));

  console.log(`Parsed ${fresh.length} trips from PDF, skipped ${skipped}.`);
  for (const id of [...PDF_LINES]) console.log(`  ${lineById[id].name} (${id}): ${perLine[id] ?? 0}`);
  console.log(`Kept ${kept.length} non-PDF trips (Cikarang loop). Total ${merged.length}.`);
  if (mismatches.length) {
    console.log(`\n${mismatches.length} row(s) skipped on stop-count mismatch (check transcription):`);
    for (const m of mismatches.slice(0, 40)) console.log(`  ${m}`);
    if (mismatches.length > 40) console.log(`  …and ${mismatches.length - 40} more`);
  }

  // Sanity: every station on a PDF line should now be served by some trip.
  const served = new Set<string>();
  for (const t of merged) {
    const l = lineById[t.line];
    for (const [i] of t.stops) served.add(l.stations[i]);
  }
  const empty: string[] = [];
  for (const id of PDF_LINES) for (const s of lineById[id].stations) if (!served.has(s)) empty.push(`${id}/${s}`);
  console.log(empty.length ? `\nEMPTY stations: ${[...new Set(empty)].join(", ")}` : `\nNo empty stations on PDF lines.`);
}

main();
