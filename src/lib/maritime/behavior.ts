/**
 * Vessel behaviour detection over the in-memory AIS picture.
 *
 * These are heuristics on terrestrial AIS (aisstream.io), not evidence:
 * coverage is patchy offshore, and slow or stopped ships are usually doing
 * something ordinary (waiting for a berth, bunkering, lightering at an
 * approved anchorage). Each event says what was observed so an analyst can
 * check it. Definitions loosely follow Global Fishing Watch's published
 * event types (AIS gaps, loitering, encounters).
 *
 * All functions are pure: they take vessels and a clock and return events.
 */
import type { ShipCategory, TrackPoint, Vessel } from './ais';
import { distanceKm } from './geo';

export type BehaviorEventType = 'AIS_GAP' | 'LOITERING' | 'STS_CANDIDATE';
export type Confidence = 'low' | 'medium';

export interface BehaviorEvent {
  id: string;
  type: BehaviorEventType;
  lat: number;
  lng: number;
  mmsi: number[];
  names: string[];
  /** Epoch ms when the behaviour was first observed. */
  start: number;
  /** Epoch ms of the latest observation. */
  end: number;
  confidence: Confidence;
  detail: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

export const BEHAVIOR_PARAMS = {
  /** A vessel silent for at least this long after being under way. */
  gapMinMs: 30 * MIN,
  gapMaxMs: 6 * HOUR,
  gapMinSpeedKn: 3,
  /** Other vessels heard recently near the last fix = we had coverage there. */
  coverageRadiusKm: 50,
  coverageRecentMs: 10 * MIN,
  coverageMinNeighbours: 3,
  coverageStrongNeighbours: 10,
  /** Stopped this long, away from known ports. */
  loiterMinMs: 2 * HOUR,
  loiterMaxSpeedKn: 2,
  /** Two slow ships this close, now and 30 min ago. */
  stsMaxDistanceKm: 0.5,
  stsPastMaxDistanceKm: 1,
  stsMinDurationMs: 30 * MIN,
  stsMaxSpeedKn: 2,
  /** Minimum distance from any catalogued port for loitering / STS. */
  portExclusionKm: 30,
} as const;

/** Ship types for which stopping offshore is normal work, not a signal. */
const ROUTINE_STOPPERS = new Set<ShipCategory>(['fishing', 'tug', 'service', 'pleasure', 'passenger', 'military']);

const label = (v: Vessel) => v.name || `MMSI ${v.mmsi}`;

/** Spatial hash over lat/lng cells for neighbour queries. */
class Grid<T extends LatLng> {
  private cells = new Map<string, T[]>();
  constructor(private cellDeg: number, items: T[]) {
    for (const it of items) {
      const k = this.key(it.lat, it.lng);
      const list = this.cells.get(k);
      if (list) list.push(it);
      else this.cells.set(k, [it]);
    }
  }
  private key(lat: number, lng: number) {
    return `${Math.floor(lat / this.cellDeg)}:${Math.floor(lng / this.cellDeg)}`;
  }
  /** Items within `km` of the point (cells sized so one ring suffices). */
  near(lat: number, lng: number, km: number): T[] {
    const cy = Math.floor(lat / this.cellDeg);
    const cx = Math.floor(lng / this.cellDeg);
    // Longitude cells shrink toward the poles; widen the ring accordingly.
    const lngRing = Math.min(180, Math.ceil(1 / Math.max(0.05, Math.cos((lat * Math.PI) / 180))));
    const out: T[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -lngRing; dx <= lngRing; dx++) {
        const list = this.cells.get(`${cy + dy}:${cx + dx}`);
        if (!list) continue;
        for (const it of list) if (distanceKm(lat, lng, it.lat, it.lng) <= km) out.push(it);
      }
    }
    return out;
  }
}

const farFromPorts = (p: LatLng, ports: LatLng[], km: number) =>
  ports.every((q) => distanceKm(p.lat, p.lng, q.lat, q.lng) >= km);

/** Track point closest in time to `t`, if within `toleranceMs`. */
export function pointAt(track: TrackPoint[] | undefined, t: number, toleranceMs: number): TrackPoint | null {
  if (!track?.length) return null;
  let best: TrackPoint | null = null;
  for (const p of track) if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
  return best && Math.abs(best.t - t) <= toleranceMs ? best : null;
}

/**
 * AIS gaps: a ship under way stops transmitting while other ships around
 * its last position are still being received (so it is not simply out of
 * receiver range).
 */
export function detectAisGaps(vessels: Vessel[], now: number, ports: LatLng[], P = BEHAVIOR_PARAMS): BehaviorEvent[] {
  const recent = vessels.filter((v) => now - v.updatedAt <= P.coverageRecentMs);
  const grid = new Grid(P.coverageRadiusKm / 111, recent);
  const events: BehaviorEvent[] = [];
  for (const v of vessels) {
    const silentFor = now - v.updatedAt;
    if (silentFor < P.gapMinMs || silentFor > P.gapMaxMs) continue;
    if ((v.speed ?? 0) < P.gapMinSpeedKn) continue;
    if (!farFromPorts(v, ports, P.portExclusionKm)) continue;
    const neighbours = grid.near(v.lat, v.lng, P.coverageRadiusKm).filter((o) => o.mmsi !== v.mmsi).length;
    if (neighbours < P.coverageMinNeighbours) continue;
    events.push({
      id: `AIS_GAP-${v.mmsi}`,
      type: 'AIS_GAP',
      lat: v.lat,
      lng: v.lng,
      mmsi: [v.mmsi],
      names: [label(v)],
      start: v.updatedAt,
      end: now,
      confidence: neighbours >= P.coverageStrongNeighbours ? 'medium' : 'low',
      detail: `Silent ${Math.round(silentFor / MIN)} min after last fix at ${v.speed?.toFixed(1)} kn; ${neighbours} other ships still heard within ${P.coverageRadiusKm} km`,
    });
  }
  return events;
}

/** Loitering: a merchant ship stopped for hours away from known ports. */
export function detectLoitering(vessels: Vessel[], now: number, ports: LatLng[], P = BEHAVIOR_PARAMS): BehaviorEvent[] {
  const events: BehaviorEvent[] = [];
  for (const v of vessels) {
    if (now - v.updatedAt > P.coverageRecentMs) continue;
    if (ROUTINE_STOPPERS.has(v.type) || v.navStatus === 5) continue; // 5 = moored
    const track = v.track ?? [];
    const first = track[0];
    if (!first || v.updatedAt - first.t < P.loiterMinMs) continue;
    const window = track.filter((p) => p.t >= v.updatedAt - P.loiterMinMs);
    const allSlow = window.length >= 3 && window.every((p) => p.sog !== undefined && p.sog <= P.loiterMaxSpeedKn);
    if (!allSlow || !farFromPorts(v, ports, P.portExclusionKm)) continue;
    // Start of the slow stretch: walk back while the ship stays slow.
    let start = window[0].t;
    for (let i = track.length - 1; i >= 0; i--) {
      const p = track[i];
      if (p.sog === undefined || p.sog > P.loiterMaxSpeedKn) break;
      start = p.t;
    }
    events.push({
      id: `LOITERING-${v.mmsi}`,
      type: 'LOITERING',
      lat: v.lat,
      lng: v.lng,
      mmsi: [v.mmsi],
      names: [label(v)],
      start,
      end: v.updatedAt,
      confidence: v.navStatus === 1 ? 'low' : 'medium', // declared "at anchor" is less unusual
      detail: `${Math.round((v.updatedAt - start) / MIN)} min at ≤${P.loiterMaxSpeedKn} kn, ≥${P.portExclusionKm} km from catalogued ports`,
    });
  }
  return events;
}

/**
 * Possible ship-to-ship transfer: two slow ships, at least one a tanker,
 * side by side now and still close 30 minutes earlier, away from ports.
 */
export function detectStsCandidates(vessels: Vessel[], now: number, ports: LatLng[], P = BEHAVIOR_PARAMS): BehaviorEvent[] {
  const slow = vessels.filter(
    (v) => now - v.updatedAt <= P.coverageRecentMs && v.speed !== undefined && v.speed <= P.stsMaxSpeedKn,
  );
  const grid = new Grid(0.05, slow);
  const seen = new Set<string>();
  const events: BehaviorEvent[] = [];
  for (const a of slow) {
    for (const b of grid.near(a.lat, a.lng, P.stsMaxDistanceKm)) {
      if (b.mmsi <= a.mmsi) continue; // each pair once, never self
      if (a.type !== 'tanker' && b.type !== 'tanker') continue;
      const key = `${a.mmsi}-${b.mmsi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const mid = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
      if (!farFromPorts(mid, ports, P.portExclusionKm)) continue;
      const t0 = Math.min(a.updatedAt, b.updatedAt) - P.stsMinDurationMs;
      const pa = pointAt(a.track, t0, 10 * MIN);
      const pb = pointAt(b.track, t0, 10 * MIN);
      if (!pa || !pb || distanceKm(pa.lat, pa.lng, pb.lat, pb.lng) > P.stsPastMaxDistanceKm) continue;
      const bothTankers = a.type === 'tanker' && b.type === 'tanker';
      events.push({
        id: `STS_CANDIDATE-${key}`,
        type: 'STS_CANDIDATE',
        lat: mid.lat,
        lng: mid.lng,
        mmsi: [a.mmsi, b.mmsi],
        names: [label(a), label(b)],
        start: Math.min(pa.t, pb.t),
        end: Math.max(a.updatedAt, b.updatedAt),
        confidence: bothTankers ? 'medium' : 'low',
        detail: `${Math.round(distanceKm(a.lat, a.lng, b.lat, b.lng) * 1000)} m apart for ≥${Math.round(P.stsMinDurationMs / MIN)} min at ≤${P.stsMaxSpeedKn} kn, ≥${P.portExclusionKm} km from catalogued ports`,
      });
    }
  }
  return events;
}

export function detectBehavior(vessels: Vessel[], now: number, ports: LatLng[]): BehaviorEvent[] {
  return [
    ...detectAisGaps(vessels, now, ports),
    ...detectLoitering(vessels, now, ports),
    ...detectStsCandidates(vessels, now, ports),
  ];
}
