import WebSocket from 'ws';
import { distanceKm } from './geo';

/**
 * Live AIS ingestion from aisstream.io (free key: https://aisstream.io).
 *
 * One WebSocket per server process keeps an in-memory picture of recent
 * vessel positions. It is started lazily on first use (never at import
 * time, so `next build` does not open sockets) and reconnects with
 * exponential backoff. In serverless deployments the cache only lives as
 * long as the warm instance; use the Docker image for a persistent feed.
 */

export type ShipCategory =
  | 'cargo' | 'tanker' | 'passenger' | 'fishing' | 'military'
  | 'service' | 'tug' | 'pleasure' | 'other' | 'unknown';

export interface Vessel {
  mmsi: number;
  name?: string;
  lat: number;
  lng: number;
  /** Speed over ground, knots. */
  speed?: number;
  /** Course over ground, degrees. */
  course?: number;
  /** True heading, degrees (falls back to course). */
  heading?: number;
  /** AIS navigational status (0 under way, 1 at anchor, 5 moored, ...). */
  navStatus?: number;
  type: ShipCategory;
  typeCode?: number;
  destination?: string;
  imo?: number;
  callsign?: string;
  /** Maximum static draught, metres. */
  draught?: number;
  /** Length overall, metres (AIS dimensions A+B). */
  length?: number;
  updatedAt: number;
  /** Recent positions, oldest first (server-side only; see appendTrackPoint). */
  track?: TrackPoint[];
}

export interface TrackPoint {
  t: number;
  lat: number;
  lng: number;
  /** Speed over ground, knots. */
  sog?: number;
}

export interface AisStatus {
  configured: boolean;
  connected: boolean;
  lastMessageAt: number | null;
  vessels: number;
}

const MAX_VESSELS = 20_000;
/** A vessel counts as "live" while its last fix is younger than this. */
export const ACTIVE_MS = 15 * 60 * 1000;
/** Vessels stay in memory this long after their last fix (AIS-gap detection). */
export const RETAIN_MS = 6 * 60 * 60 * 1000;
const TRACK_SAMPLE_MS = 3 * 60 * 1000;
const TRACK_SAMPLE_KM = 1;
const TRACK_WINDOW_MS = 3 * 60 * 60 * 1000;
const TRACK_MAX_POINTS = 80;
const MIN_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;

// Default: whole world. Override with AIS_BOUNDING_BOXES, a JSON array of
// [[lat1, lng1], [lat2, lng2]] boxes, to reduce volume on small servers.
const WORLD: number[][][] = [[[-90, -180], [90, 180]]];

interface AisState {
  vessels: Map<number, Vessel>;
  socket: WebSocket | null;
  connected: boolean;
  connecting: boolean;
  lastMessageAt: number | null;
  backoffMs: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
}

const g = globalThis as unknown as { __nautikosAis?: AisState };
const state: AisState = (g.__nautikosAis ??= {
  vessels: new Map(),
  socket: null,
  connected: false,
  connecting: false,
  lastMessageAt: null,
  backoffMs: MIN_BACKOFF_MS,
  reconnectTimer: null,
});

/** Maps an AIS "type of ship and cargo" code (0-99) to a display category. */
export function shipCategory(typeCode: number | undefined): ShipCategory {
  if (typeCode === undefined || typeCode === null || typeCode === 0) return 'unknown';
  if (typeCode === 30) return 'fishing';
  if (typeCode === 35) return 'military';
  if (typeCode === 31 || typeCode === 32 || typeCode === 52) return 'tug';
  if (typeCode === 36 || typeCode === 37) return 'pleasure';
  if ((typeCode >= 40 && typeCode <= 49) || (typeCode >= 60 && typeCode <= 69)) return 'passenger';
  if (typeCode >= 50 && typeCode <= 59) return 'service';
  if (typeCode >= 70 && typeCode <= 79) return 'cargo';
  if (typeCode >= 80 && typeCode <= 89) return 'tanker';
  return 'other';
}

const isValidLat = (v: unknown): v is number => typeof v === 'number' && v >= -90 && v <= 90;
const isValidLng = (v: unknown): v is number => typeof v === 'number' && v >= -180 && v <= 180;
const cleanText = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  // AIS pads text fields with '@' and spaces.
  const s = v.replace(/[@\s]+$/, '').trim();
  return s || undefined;
};

/**
 * Applies one aisstream.io message to a vessel record. Returns the updated
 * record, or null when the message carries nothing usable. Pure: exported
 * for tests.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyAisMessage(existing: Vessel | undefined, msg: any, now = Date.now()): Vessel | null {
  const mmsi = msg?.MetaData?.MMSI;
  if (typeof mmsi !== 'number' || !mmsi) return null;

  const v: Vessel = existing ? { ...existing } : { mmsi, lat: NaN, lng: NaN, type: 'unknown', updatedAt: now };
  const metaName = cleanText(msg.MetaData?.ShipName);
  if (metaName) v.name = metaName;

  if (msg.MessageType === 'PositionReport' && msg.Message?.PositionReport) {
    const r = msg.Message.PositionReport;
    // 91 / 181 mean "not available" in AIS.
    if (!isValidLat(r.Latitude) || !isValidLng(r.Longitude)) return existing ?? null;
    v.lat = r.Latitude;
    v.lng = r.Longitude;
    v.speed = typeof r.Sog === 'number' && r.Sog < 102.3 ? r.Sog : undefined; // 102.3 = n/a
    v.course = typeof r.Cog === 'number' && r.Cog < 360 ? r.Cog : undefined; // 360 = n/a
    v.heading = typeof r.TrueHeading === 'number' && r.TrueHeading < 360 ? r.TrueHeading : v.course; // 511 = n/a
    v.navStatus = typeof r.NavigationalStatus === 'number' ? r.NavigationalStatus : undefined;
    v.updatedAt = now;
    v.track = appendTrackPoint(existing?.track, { t: now, lat: v.lat, lng: v.lng, sog: v.speed });
  } else if (msg.MessageType === 'ShipStaticData' && msg.Message?.ShipStaticData) {
    const s = msg.Message.ShipStaticData;
    v.name = cleanText(s.Name) ?? v.name;
    v.destination = cleanText(s.Destination) ?? v.destination;
    v.callsign = cleanText(s.CallSign) ?? v.callsign;
    if (typeof s.ImoNumber === 'number' && s.ImoNumber > 0) v.imo = s.ImoNumber;
    if (typeof s.Type === 'number') {
      v.typeCode = s.Type;
      v.type = shipCategory(s.Type);
    }
    if (typeof s.MaximumStaticDraught === 'number' && s.MaximumStaticDraught > 0) v.draught = s.MaximumStaticDraught;
    const d = s.Dimension;
    if (d && typeof d.A === 'number' && typeof d.B === 'number' && d.A + d.B > 0) v.length = d.A + d.B;
  } else {
    return existing ?? null;
  }
  return v;
}

/**
 * Adds a point to a vessel track, sampling at most every 3 min (or after a
 * 1 km move) and keeping the last 3 h. Returns a new array. Exported for tests.
 */
export function appendTrackPoint(track: TrackPoint[] | undefined, p: TrackPoint): TrackPoint[] {
  const prev = track ?? [];
  const last = prev[prev.length - 1];
  if (last) {
    const moved = distanceKm(last.lat, last.lng, p.lat, p.lng);
    if (p.t - last.t < TRACK_SAMPLE_MS && moved < TRACK_SAMPLE_KM) return prev;
  }
  const cutoff = p.t - TRACK_WINDOW_MS;
  const next = prev.filter((q) => q.t >= cutoff);
  next.push(p);
  return next.length > TRACK_MAX_POINTS ? next.slice(next.length - TRACK_MAX_POINTS) : next;
}

function boundingBoxes(): number[][][] {
  const raw = process.env.AIS_BOUNDING_BOXES;
  if (!raw) return WORLD;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    console.warn('[NAUTIKOS] AIS_BOUNDING_BOXES is not valid JSON; using the whole world');
  }
  return WORLD;
}

function scheduleReconnect() {
  if (state.reconnectTimer) return;
  const delay = state.backoffMs;
  state.backoffMs = Math.min(state.backoffMs * 2, MAX_BACKOFF_MS);
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    connect();
  }, delay);
  state.reconnectTimer.unref?.();
}

function connect() {
  const apiKey = process.env.AIS_API_KEY;
  if (!apiKey || state.connecting || state.socket) return;
  state.connecting = true;

  let ws: WebSocket;
  try {
    ws = new WebSocket('wss://stream.aisstream.io/v0/stream');
  } catch (e) {
    state.connecting = false;
    console.warn('[NAUTIKOS] AIS socket could not be created:', e instanceof Error ? e.message : e);
    scheduleReconnect();
    return;
  }
  state.socket = ws;

  ws.on('open', () => {
    state.connecting = false;
    state.connected = true;
    ws.send(JSON.stringify({
      APIKey: apiKey,
      BoundingBoxes: boundingBoxes(),
      FilterMessageTypes: ['PositionReport', 'ShipStaticData'],
    }));
  });

  ws.on('message', (data) => {
    let msg: unknown;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    // aisstream reports a bad key / subscription as {"error": "..."}.
    if (msg && typeof msg === 'object' && 'error' in msg) {
      console.warn('[NAUTIKOS] aisstream error:', (msg as { error: unknown }).error);
      return;
    }
    const now = Date.now();
    state.lastMessageAt = now;
    state.backoffMs = MIN_BACKOFF_MS;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mmsi = (msg as any)?.MetaData?.MMSI;
    const updated = applyAisMessage(state.vessels.get(mmsi), msg, now);
    if (!updated || Number.isNaN(updated.lat)) return;
    // Re-insert so Map order tracks recency (oldest first for eviction).
    state.vessels.delete(updated.mmsi);
    state.vessels.set(updated.mmsi, updated);
    if (state.vessels.size > MAX_VESSELS) {
      const oldest = state.vessels.keys().next().value;
      if (oldest !== undefined) state.vessels.delete(oldest);
    }
  });

  ws.on('close', () => {
    state.socket = null;
    state.connected = false;
    state.connecting = false;
    scheduleReconnect();
  });

  // `ws` always emits 'close' after 'error', which schedules the reconnect.
  ws.on('error', (err) => {
    console.warn('[NAUTIKOS] AIS socket error:', err.message);
  });
}

/** Starts the AIS feed if AIS_API_KEY is set (idempotent). */
export function ensureAisStream(): void {
  connect();
}

/**
 * Every vessel still in memory (last fix within 6 h), including ones that
 * have gone silent. Use getVessels() for the live picture.
 */
export function getAllVessels(now = Date.now()): Vessel[] {
  ensureAisStream();
  const out: Vessel[] = [];
  for (const [mmsi, v] of state.vessels) {
    if (now - v.updatedAt > RETAIN_MS) {
      state.vessels.delete(mmsi);
      continue;
    }
    out.push(v);
  }
  return out;
}

/** Vessels whose last fix is younger than 15 minutes. */
export function getVessels(now = Date.now()): Vessel[] {
  return getAllVessels(now).filter((v) => now - v.updatedAt <= ACTIVE_MS);
}

export function getAisStatus(): AisStatus {
  return {
    configured: Boolean(process.env.AIS_API_KEY),
    connected: state.connected,
    lastMessageAt: state.lastMessageAt,
    vessels: state.vessels.size,
  };
}
