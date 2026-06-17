// Schedule-driven train simulation.
//
// Trains are driven by the REAL KRL timetable fetched from the KCI API
// (scripts/build-timetable.ts -> src/data/timetable.json). Each trip is an
// ordered list of (lineStationIndex, time) stops. At any clock time we find the
// segment a train is on and interpolate its position along the line's real OSM
// track geometry, with ease-in/out near stations.

import { LINES, STATIONS, type Line } from "@/data/krl";
import { TRACKS } from "@/data/tracks";
import timetable from "@/data/timetable.json";

// The service day runs 03:00 → 02:59:59 next day (post-midnight trips are stored
// as extended seconds, e.g. 25:15 = 90900). The loop wraps at 02:59:59, which
// sits inside the nightly no-train window (last train ends ~01:15, first starts
// 03:47), so trains never pop in/out of existence at the wrap. Ending at 02:59
// (rather than 02:30) means opening the app anytime between 02:30 and 03:00 maps
// to the real time instead of snapping straight to 03:00.
export const DAY_START = 3 * 3600; // 03:00
export const DAY_END = 26 * 3600 + 59 * 60 + 59; // 02:59:59 next day (extended seconds)
export const DAY_SPAN = DAY_END - DAY_START;

// Station dwell: instead of clipping through a stop at the exact scheduled second,
// a train reaches the platform ARRIVE_EARLY s before its scheduled time and pulls
// away DEPART_LATE s after — e.g. a 10:40 stop is occupied from 10:39:50 to
// 10:40:05. Only the on-map motion uses this; the listed timetables keep the
// exact scheduled times.
const ARRIVE_EARLY = 10;
const DEPART_LATE = 5;
// At its terminus the train has nowhere to go, so it lingers on the map this long
// after arriving before disappearing.
const TERMINUS_LINGER = 15;

export interface Train {
  id: string;
  lineId: string;
  color: string;
  coord: [number, number];
  bearing: number;
  atStation: boolean;
  origin: string;
  destination: string;
}

interface RawTrip {
  id: string;
  line: string;
  stops: [number, number][]; // [lineStationIndex, secondsOfDay]
}

interface LinePlan {
  line: Line;
  coords: [number, number][];
  cum: number[]; // cumulative along-track distance (m) per vertex
  stationDist: number[]; // along-track distance (m) of each line station
}

function distanceM(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const lat1 = (a[1] * Math.PI) / 180;
  const lat2 = (b[1] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function bearing(a: [number, number], b: [number, number]): number {
  const lat1 = (a[1] * Math.PI) / 180;
  const lat2 = (b[1] * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Ease-in/out so trains accelerate out of and decelerate into stations.
function ease(f: number): number {
  return f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
}

// Per-line geometry plan.
const PLANS: Record<string, LinePlan> = {};
for (const line of LINES) {
  const track = TRACKS[line.id];
  const coords = track.coords;
  const cum: number[] = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distanceM(coords[i - 1], coords[i]));
  const stationDist = track.stationIndex.map((idx) => cum[idx]);
  PLANS[line.id] = { line, coords, cum, stationDist };
}

interface Trip {
  id: string;
  lineId: string;
  color: string;
  origin: string;
  destination: string;
  plan: LinePlan;
  d: number[]; // along-track distance at each stop
  t: number[]; // time (s) at each stop
}

const stationName = (line: Line, idx: number) => STATIONS[line.stations[idx]].name;

// Every call of a train at a station — what the station sidebar lists.
export interface StationStop {
  trainId: string;
  lineId: string;
  lineName: string;
  color: string;
  destination: string;
  timeSec: number; // time the train is at this station (seconds since midnight)
}
const STATION_STOPS: Record<string, StationStop[]> = {};

// One call of a specific train at a specific station — what the train sidebar lists.
export interface TrainStop {
  stationId: string;
  stationName: string;
  timeSec: number;
}
// Everything the train sidebar needs to describe a single service.
export interface TrainDetail {
  id: string;
  lineId: string;
  lineName: string;
  color: string;
  origin: string;
  destination: string;
  stops: TrainStop[];
}
const TRAIN_DETAILS: Record<string, TrainDetail> = {};

// One service on a line — what the line sidebar's train table lists. Whether it
// is "active" depends on the clock, so that's computed in the UI from sim time.
export interface LineTrain {
  id: string;
  lineId: string;
  startStation: string;
  startSec: number;
  endStation: string;
  endSec: number;
}
const LINE_TRAINS: Record<string, LineTrain[]> = {};

const TRIPS: Trip[] = (timetable as unknown as { trips: RawTrip[] }).trips
  .filter((tr) => PLANS[tr.line] && tr.stops.length >= 2)
  .map((tr) => {
    const plan = PLANS[tr.line];
    const stops = tr.stops;
    const destination = stationName(plan.line, stops[stops.length - 1][0]);
    for (const [idx, sec] of stops) {
      const sid = plan.line.stations[idx];
      (STATION_STOPS[sid] ??= []).push({
        trainId: tr.id,
        lineId: tr.line,
        lineName: plan.line.name,
        color: plan.line.color,
        destination,
        timeSec: sec,
      });
    }
    TRAIN_DETAILS[tr.id] = {
      id: tr.id,
      lineId: tr.line,
      lineName: plan.line.name,
      color: plan.line.color,
      origin: stationName(plan.line, stops[0][0]),
      destination,
      stops: stops.map(([idx, sec]) => ({
        stationId: plan.line.stations[idx],
        stationName: stationName(plan.line, idx),
        timeSec: sec,
      })),
    };
    (LINE_TRAINS[tr.line] ??= []).push({
      id: tr.id,
      lineId: tr.line,
      startStation: stationName(plan.line, stops[0][0]),
      startSec: stops[0][1],
      endStation: destination,
      endSec: stops[stops.length - 1][1],
    });
    // Expand each scheduled stop into an arrival + departure knot at the same
    // distance, so the train dwells at the platform instead of clipping through.
    // The terminus lingers longer before the trip ends. `prev` keeps the times
    // monotonic even if two scheduled stops are closer than the dwell window.
    const d: number[] = [];
    const t: number[] = [];
    const lastIdx = stops.length - 1;
    let prev = -Infinity;
    for (let i = 0; i < stops.length; i++) {
      const [idx, sec] = stops[i];
      const dist = plan.stationDist[idx];
      const arrive = Math.max(sec - ARRIVE_EARLY, prev);
      const depart = Math.max(sec + (i === lastIdx ? TERMINUS_LINGER : DEPART_LATE), arrive);
      d.push(dist, dist);
      t.push(arrive, depart);
      prev = depart;
    }

    return {
      id: tr.id,
      lineId: tr.line,
      color: plan.line.color,
      origin: stationName(plan.line, stops[0][0]),
      destination,
      plan,
      d,
      t,
    };
  });

for (const k of Object.keys(STATION_STOPS)) STATION_STOPS[k].sort((a, b) => a.timeSec - b.timeSec);

// All scheduled train calls at a station, ordered by time.
export function stationSchedule(stationId: string): StationStop[] {
  return STATION_STOPS[stationId] ?? [];
}

// Full schedule for one train (its ordered station stops), for the train sidebar.
export function trainDetail(trainId: string): TrainDetail | null {
  return TRAIN_DETAILS[trainId] ?? null;
}

// Every service across the given line ids (a line + its routings), by start time.
export function lineTrains(lineIds: string[]): LineTrain[] {
  const out: LineTrain[] = [];
  for (const id of lineIds) if (LINE_TRAINS[id]) out.push(...LINE_TRAINS[id]);
  return out.sort((a, b) => a.startSec - b.startSec);
}

// Lightweight list of every train, for the search box.
export interface TrainRef {
  id: string;
  lineName: string;
  origin: string;
  destination: string;
}
export function allTrains(): TrainRef[] {
  return Object.values(TRAIN_DETAILS).map((d) => ({
    id: d.id,
    lineName: d.lineName,
    origin: d.origin,
    destination: d.destination,
  }));
}

// Interpolate a [lng,lat] point at along-track distance `dist` (binary search).
function pointAtDistance(coords: [number, number][], cum: number[], dist: number): [number, number] {
  const total = cum[cum.length - 1];
  if (dist <= 0) return coords[0];
  if (dist >= total) return coords[coords.length - 1];
  let lo = 0;
  let hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= dist) lo = mid;
    else hi = mid;
  }
  const segLen = cum[hi] - cum[lo] || 1;
  const f = (dist - cum[lo]) / segLen;
  return [
    coords[lo][0] + (coords[hi][0] - coords[lo][0]) * f,
    coords[lo][1] + (coords[hi][1] - coords[lo][1]) * f,
  ];
}

// All trains active at clock time `nowS` (seconds since local midnight).
export function trainsAt(nowS: number): Train[] {
  const out: Train[] = [];

  for (const trip of TRIPS) {
    const { t, d } = trip;
    const n = t.length;
    if (nowS < t[0] || nowS > t[n - 1]) continue;

    // Segment containing nowS: t[lo] <= nowS < t[hi].
    let lo = 0;
    let hi = n - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (t[mid] <= nowS) lo = mid;
      else hi = mid;
    }
    const f = ease((nowS - t[lo]) / (t[hi] - t[lo] || 1));
    const dist = d[lo] + (d[hi] - d[lo]) * f;
    const coord = pointAtDistance(trip.plan.coords, trip.plan.cum, dist);
    const ahead = pointAtDistance(
      trip.plan.coords,
      trip.plan.cum,
      dist + (d[hi] >= d[lo] ? 15 : -15),
    );

    out.push({
      id: trip.id,
      lineId: trip.lineId,
      color: trip.color,
      origin: trip.origin,
      destination: trip.destination,
      coord,
      bearing: bearing(coord, ahead),
      atStation: false,
    });
  }

  return out;
}
