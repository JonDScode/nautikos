/**
 * NAUTIKOS maritime picture: static port / chokepoint catalog enriched with
 * live AIS (aisstream.io) and chokepoint transit statistics (IMF PortWatch).
 * Shared by /api/maritime, /api/markets and the supply-chain routes so no
 * route has to call another over HTTP.
 */
import { ACTIVE_MS, getAisStatus, getAllVessels, type AisStatus, type Vessel } from './ais';
import { detectBehavior, type BehaviorEvent } from './behavior';
import { peekVesselSanctions } from '../sanctions';
import { distanceKm, round } from './geo';
import { getPortWatchSnapshot, type DisruptionLevel } from './portwatch';

export type RiskLevel = 'LOW' | 'MODERATE' | 'ELEVATED' | 'HIGH' | 'CRITICAL';
const RISK_ORDER: RiskLevel[] = ['LOW', 'MODERATE', 'ELEVATED', 'HIGH', 'CRITICAL'];
export const maxRisk = (a: RiskLevel, b: RiskLevel): RiskLevel =>
  RISK_ORDER.indexOf(a) >= RISK_ORDER.indexOf(b) ? a : b;

export interface Port {
  name: string;
  country: string;
  lat: number;
  lng: number;
  type: 'container' | 'energy' | 'naval';
  volume?: string;
  fleet?: string;
  rank?: number;
}

export const PORTS: Port[] = [
  // ── Top Container Ports ──
  { name: 'Shanghai', country: 'CN', lat: 31.23, lng: 121.47, type: 'container', volume: '47.3M TEU', rank: 1 },
  { name: 'Singapore', country: 'SG', lat: 1.26, lng: 103.84, type: 'container', volume: '37.2M TEU', rank: 2 },
  { name: 'Ningbo-Zhoushan', country: 'CN', lat: 29.87, lng: 121.55, type: 'container', volume: '33.3M TEU', rank: 3 },
  { name: 'Shenzhen', country: 'CN', lat: 22.54, lng: 114.05, type: 'container', volume: '30.0M TEU', rank: 4 },
  { name: 'Guangzhou', country: 'CN', lat: 23.08, lng: 113.32, type: 'container', volume: '24.2M TEU', rank: 5 },
  { name: 'Busan', country: 'KR', lat: 35.10, lng: 129.04, type: 'container', volume: '22.7M TEU', rank: 6 },
  { name: 'Qingdao', country: 'CN', lat: 36.07, lng: 120.38, type: 'container', volume: '22.0M TEU', rank: 7 },
  { name: 'Rotterdam', country: 'NL', lat: 51.90, lng: 4.50, type: 'container', volume: '14.5M TEU', rank: 8 },
  { name: 'Tokyo', country: 'JP', lat: 35.61, lng: 139.79, type: 'container', volume: '4.5M TEU' },
  { name: 'Yokohama', country: 'JP', lat: 35.45, lng: 139.66, type: 'container', volume: '2.9M TEU' },
  { name: 'Kobe', country: 'JP', lat: 34.67, lng: 135.21, type: 'container', volume: '2.8M TEU' },
  { name: 'Nagoya', country: 'JP', lat: 35.08, lng: 136.87, type: 'container', volume: '2.6M TEU' },
  { name: 'Osaka', country: 'JP', lat: 34.63, lng: 135.41, type: 'container', volume: '2.1M TEU' },
  { name: 'Hakata (Fukuoka)', country: 'JP', lat: 33.60, lng: 130.40, type: 'container', volume: '0.9M TEU' },
  { name: 'Kitakyushu', country: 'JP', lat: 33.91, lng: 130.93, type: 'container', volume: '0.5M TEU' },
  { name: 'Shimizu', country: 'JP', lat: 35.00, lng: 138.50, type: 'container', volume: '0.5M TEU' },
  { name: 'Tomakomai', country: 'JP', lat: 42.63, lng: 141.63, type: 'container', volume: '0.4M TEU' },
  { name: 'Niigata', country: 'JP', lat: 37.95, lng: 139.06, type: 'container', volume: '0.2M TEU' },
  { name: 'Sendai', country: 'JP', lat: 38.27, lng: 141.02, type: 'container', volume: '0.2M TEU' },
  { name: 'Mizushima', country: 'JP', lat: 34.50, lng: 133.72, type: 'energy', volume: 'Industrial' },
  { name: 'Yokkaichi', country: 'JP', lat: 34.95, lng: 136.65, type: 'energy', volume: 'Industrial' },
  { name: 'Dubai (Jebel Ali)', country: 'AE', lat: 25.01, lng: 55.06, type: 'container', volume: '14.0M TEU', rank: 9 },
  { name: 'Port Klang', country: 'MY', lat: 2.99, lng: 101.39, type: 'container', volume: '13.2M TEU', rank: 10 },
  { name: 'Antwerp', country: 'BE', lat: 51.30, lng: 4.40, type: 'container', volume: '12.0M TEU', rank: 11 },
  { name: 'Xiamen', country: 'CN', lat: 24.48, lng: 118.09, type: 'container', volume: '11.4M TEU', rank: 12 },
  { name: 'Hamburg', country: 'DE', lat: 53.55, lng: 9.97, type: 'container', volume: '8.7M TEU', rank: 14 },
  { name: 'Los Angeles', country: 'US', lat: 33.74, lng: -118.27, type: 'container', volume: '9.9M TEU', rank: 13 },
  { name: 'Long Beach', country: 'US', lat: 33.75, lng: -118.19, type: 'container', volume: '8.0M TEU', rank: 15 },
  { name: 'Tanjung Pelepas', country: 'MY', lat: 1.36, lng: 103.55, type: 'container', volume: '9.8M TEU', rank: 16 },
  { name: 'Savannah', country: 'US', lat: 32.08, lng: -81.09, type: 'container', volume: '5.6M TEU', rank: 20 },
  { name: 'Felixstowe', country: 'GB', lat: 51.96, lng: 1.35, type: 'container', volume: '3.8M TEU', rank: 25 },
  { name: 'Santos', country: 'BR', lat: -23.95, lng: -46.31, type: 'container', volume: '4.2M TEU', rank: 22 },
  { name: 'Colombo', country: 'LK', lat: 6.94, lng: 79.84, type: 'container', volume: '7.2M TEU', rank: 17 },

  // ── Energy/Oil Ports ──
  { name: 'Ras Tanura', country: 'SA', lat: 26.64, lng: 50.16, type: 'energy', volume: '6.5M bpd' },
  { name: 'Fujairah', country: 'AE', lat: 25.14, lng: 56.35, type: 'energy', volume: '3.5M bpd' },
  { name: 'Novorossiysk', country: 'RU', lat: 44.72, lng: 37.77, type: 'energy', volume: '2.8M bpd' },
  { name: 'Houston Ship Channel', country: 'US', lat: 29.73, lng: -95.27, type: 'energy', volume: '2.5M bpd' },
  { name: 'Kharg Island', country: 'IR', lat: 29.24, lng: 50.33, type: 'energy', volume: '2.0M bpd' },
  { name: 'Primorsk', country: 'RU', lat: 60.35, lng: 28.70, type: 'energy', volume: '1.6M bpd' },

  // ── Major Naval Bases ──
  { name: 'Norfolk Naval Station', country: 'US', lat: 36.95, lng: -76.33, type: 'naval', fleet: 'US Atlantic Fleet' },
  { name: 'San Diego Naval Base', country: 'US', lat: 32.69, lng: -117.15, type: 'naval', fleet: 'US Pacific Fleet' },
  { name: 'Pearl Harbor', country: 'US', lat: 21.35, lng: -157.97, type: 'naval', fleet: 'US Pacific Fleet' },
  { name: 'Yokosuka', country: 'JP', lat: 35.28, lng: 139.67, type: 'naval', fleet: 'US 7th Fleet' },
  { name: 'Severomorsk', country: 'RU', lat: 69.07, lng: 33.42, type: 'naval', fleet: 'Russian Northern Fleet' },
  { name: 'Tartus', country: 'SY', lat: 34.89, lng: 35.89, type: 'naval', fleet: 'Russian Mediterranean' },
  { name: 'Zhanjiang', country: 'CN', lat: 21.20, lng: 110.39, type: 'naval', fleet: 'PLA Navy South Sea Fleet' },
  { name: 'Qingdao Naval', country: 'CN', lat: 36.09, lng: 120.43, type: 'naval', fleet: 'PLA Navy North Sea Fleet' },
  { name: 'Portsmouth', country: 'GB', lat: 50.80, lng: -1.11, type: 'naval', fleet: 'Royal Navy' },
  { name: 'Toulon', country: 'FR', lat: 43.12, lng: 5.93, type: 'naval', fleet: 'French Navy Mediterranean' },
  { name: 'Changi Naval Base', country: 'SG', lat: 1.33, lng: 104.01, type: 'naval', fleet: 'Republic of Singapore Navy' },
  { name: 'Visakhapatnam', country: 'IN', lat: 17.69, lng: 83.30, type: 'naval', fleet: 'Indian Navy Eastern Command' },
  { name: 'Mumbai Naval', country: 'IN', lat: 18.93, lng: 72.84, type: 'naval', fleet: 'Indian Navy Western Command' },
];

/**
 * Editorial geopolitical baseline for chokepoints (keyed by PortWatch id).
 * The live transit anomaly can raise, never lower, this level.
 */
const CHOKEPOINT_CONTEXT: Record<string, { risk: RiskLevel; note: string; fallback: { name: string; lat: number; lng: number } }> = {
  chokepoint6: { risk: 'HIGH', note: '~20% of global oil flows', fallback: { name: 'Strait of Hormuz', lat: 26.57, lng: 56.25 } },
  chokepoint5: { risk: 'MODERATE', note: 'Main Indian Ocean–Pacific route', fallback: { name: 'Malacca Strait', lat: 2.5, lng: 101.5 } },
  chokepoint1: { risk: 'ELEVATED', note: '~12% of world trade before 2024', fallback: { name: 'Suez Canal', lat: 30.43, lng: 32.34 } },
  chokepoint4: { risk: 'CRITICAL', note: 'Red Sea gateway; attacks on shipping since Nov 2023', fallback: { name: 'Bab el-Mandeb Strait', lat: 12.58, lng: 43.33 } },
  chokepoint2: { risk: 'LOW', note: '~5% of world trade; drought-limited draft', fallback: { name: 'Panama Canal', lat: 9.08, lng: -79.68 } },
  chokepoint3: { risk: 'MODERATE', note: 'Black Sea access', fallback: { name: 'Bosporus Strait', lat: 41.12, lng: 29.07 } },
  chokepoint10: { risk: 'LOW', note: 'Baltic access', fallback: { name: 'Oresund Strait', lat: 55.7, lng: 12.6 } },
  chokepoint7: { risk: 'LOW', note: 'Main alternative to Suez', fallback: { name: 'Cape of Good Hope', lat: -34.36, lng: 18.47 } },
  chokepoint11: { risk: 'ELEVATED', note: 'Most of the world’s large container ships transit', fallback: { name: 'Taiwan Strait', lat: 24.0, lng: 119.0 } },
  chokepoint15: { risk: 'LOW', note: 'Malacca alternative for deep-draft ships', fallback: { name: 'Lombok Strait', lat: -8.47, lng: 115.72 } },
};

const DISRUPTION_TO_RISK: Record<DisruptionLevel, RiskLevel> = {
  NO_DATA: 'LOW', NORMAL: 'LOW', ELEVATED: 'ELEVATED', HIGH: 'HIGH', CRITICAL: 'CRITICAL',
};

export interface Chokepoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Final level: max(geopolitical baseline, transit disruption). */
  risk: RiskLevel;
  geopolitical_risk: RiskLevel;
  disruption: DisruptionLevel;
  note?: string;
  transits_7d_avg: number | null;
  transits_baseline_avg: number | null;
  tanker_transits_7d_avg: number | null;
  change_pct: number | null;
  change_vs_2023_pct: number | null;
  /** Live AIS vessels within 100 km (null when AIS is not configured). */
  live_ships: number | null;
}

export interface ChokepointsResult {
  chokepoints: Chokepoint[];
  /** Latest day of PortWatch data, or null when PortWatch was unreachable. */
  transits_as_of: string | null;
}

const countWithin = (vessels: Vessel[], lat: number, lng: number, km: number) => {
  let n = 0;
  for (const v of vessels) if (distanceKm(lat, lng, v.lat, v.lng) < km) n++;
  return n;
};

export async function getChokepoints(vessels: Vessel[] | null = null): Promise<ChokepointsResult> {
  const pw = await getPortWatchSnapshot();
  const base = pw
    ? pw.chokepoints
    : Object.entries(CHOKEPOINT_CONTEXT).map(([portid, c]) => ({
        portid, ...c.fallback,
        recentAvg: null, baselineAvg: null, recentTankerAvg: null, preCrisisAvg: null,
        changePct: null, changeVsPreCrisisPct: null, disruption: 'NO_DATA' as DisruptionLevel,
      }));

  const chokepoints = base.map((c): Chokepoint => {
    const ctx = CHOKEPOINT_CONTEXT[c.portid];
    const geopolitical = ctx?.risk ?? 'LOW';
    return {
      id: c.portid,
      name: c.name,
      lat: c.lat,
      lng: c.lng,
      risk: maxRisk(geopolitical, DISRUPTION_TO_RISK[c.disruption]),
      geopolitical_risk: geopolitical,
      disruption: c.disruption,
      note: ctx?.note,
      transits_7d_avg: c.recentAvg,
      transits_baseline_avg: c.baselineAvg,
      tanker_transits_7d_avg: c.recentTankerAvg,
      change_pct: c.changePct,
      change_vs_2023_pct: c.changeVsPreCrisisPct,
      live_ships: vessels ? countWithin(vessels, c.lat, c.lng, 100) : null,
    };
  });
  return { chokepoints, transits_as_of: pw?.asOf ?? null };
}

export type Congestion = 'NORMAL' | 'CONGESTED' | 'SEVERE';

/**
 * Heuristic congestion from vessels near a port: the share of ships at
 * anchor (AIS nav status 1) among those at anchor, moored (5) or slow.
 * Exported for tests.
 */
export function portCongestion(anchored: number, moored: number): Congestion {
  const total = anchored + moored;
  const share = total > 0 ? anchored / total : 0;
  if (anchored >= 15 && share > 0.6) return 'SEVERE';
  if (anchored >= 8 && share > 0.4) return 'CONGESTED';
  return 'NORMAL';
}

export interface PortStatus extends Port {
  /** Null when there is no live AIS feed. */
  live_ships: number | null;
  anchored: number | null;
  moored: number | null;
  congestion: Congestion | null;
}

const PORT_RADIUS_KM = 30;

export function getPorts(vessels: Vessel[] | null): PortStatus[] {
  return PORTS.map((port) => {
    if (!vessels) return { ...port, live_ships: null, anchored: null, moored: null, congestion: null };
    let near = 0, anchored = 0, moored = 0;
    for (const v of vessels) {
      if (distanceKm(port.lat, port.lng, v.lat, v.lng) >= PORT_RADIUS_KM) continue;
      near++;
      if (v.navStatus === 1) anchored++;
      else if (v.navStatus === 5) moored++;
    }
    return { ...port, live_ships: near, anchored, moored, congestion: port.type === 'naval' ? null : portCongestion(anchored, moored) };
  });
}

export interface VesselSanction {
  /** OpenSanctions entity id (https://www.opensanctions.org/entities/<id>/). */
  id: string;
  name: string;
  programs: string[];
}

/** Compact vessel record sent to the browser. */
export type VesselDTO = Omit<Vessel, 'updatedAt' | 'typeCode' | 'track'> & {
  age_s: number;
  sanction?: VesselSanction;
};

export function toVesselDTO(v: Vessel, now: number, sanction?: VesselSanction | null): VesselDTO {
  return {
    mmsi: v.mmsi,
    name: v.name,
    lat: round(v.lat, 4),
    lng: round(v.lng, 4),
    speed: v.speed === undefined ? undefined : round(v.speed, 1),
    course: v.course === undefined ? undefined : Math.round(v.course),
    heading: v.heading === undefined ? undefined : Math.round(v.heading),
    navStatus: v.navStatus,
    type: v.type,
    destination: v.destination,
    imo: v.imo,
    callsign: v.callsign,
    draught: v.draught,
    length: v.length,
    age_s: Math.round((now - v.updatedAt) / 1000),
    ...(sanction ? { sanction } : {}),
  };
}

export interface MaritimeSnapshot extends ChokepointsResult {
  ports: PortStatus[];
  ships: VesselDTO[];
  /** Behaviour heuristics (AIS gaps, loitering, STS candidates). */
  events: BehaviorEvent[];
  /** Live vessels with an exact OFAC SDN match (IMO / MMSI). */
  sanctioned_ships: number;
  /** False while the OFAC list is still downloading. */
  sanctions_ready: boolean;
  ais: AisStatus;
}

const EVENTS_TTL_MS = 60 * 1000;
const g = globalThis as unknown as { __nautikosEvents?: { at: number; events: BehaviorEvent[] } };

/** Behaviour events, recomputed at most once a minute. */
function getEvents(all: Vessel[], now: number): BehaviorEvent[] {
  const cached = g.__nautikosEvents;
  if (cached && now - cached.at < EVENTS_TTL_MS) return cached.events;
  const events = detectBehavior(all, now, PORTS);
  g.__nautikosEvents = { at: now, events };
  return events;
}

export async function getMaritimeSnapshot(): Promise<MaritimeSnapshot> {
  const now = Date.now();
  const ais = getAisStatus();
  const all = ais.configured ? getAllVessels(now) : null;
  const vessels = all ? all.filter((v) => now - v.updatedAt <= ACTIVE_MS) : null;
  const { chokepoints, transits_as_of } = await getChokepoints(vessels);

  const lookup = peekVesselSanctions();
  let sanctioned = 0;
  const ships = (vessels ?? []).map((v) => {
    const hit = lookup?.(v);
    if (hit) sanctioned++;
    return toVesselDTO(v, now, hit ? { id: hit.id, name: hit.name, programs: hit.programs } : null);
  });

  return {
    ports: getPorts(vessels),
    chokepoints,
    transits_as_of,
    ships,
    events: all ? getEvents(all, now) : [],
    sanctioned_ships: sanctioned,
    sanctions_ready: lookup !== null,
    ais: getAisStatus(),
  };
}
