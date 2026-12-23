import { describe, expect, it } from 'vitest';
import type { ShipCategory, TrackPoint, Vessel } from './ais';
import { detectAisGaps, detectLoitering, detectStsCandidates, pointAt } from './behavior';

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
// Open sea in the Gulf of Oman, far from every catalogued port.
const SEA = { lat: 23.5, lng: 60.0 };
const PORT = { lat: 0, lng: 0 };
const PORTS = [PORT];

let nextMmsi = 200_000_000;
function vessel(over: Partial<Vessel> = {}): Vessel {
  return {
    mmsi: nextMmsi++,
    name: 'TEST',
    lat: SEA.lat,
    lng: SEA.lng,
    speed: 12,
    type: 'cargo' as ShipCategory,
    updatedAt: NOW,
    ...over,
  };
}

/** Track of `minutes` length ending at `end`, one point every 3 min. */
function track(end: number, minutes: number, at: { lat: number; lng: number }, sog: number): TrackPoint[] {
  const pts: TrackPoint[] = [];
  for (let m = minutes; m >= 0; m -= 3) pts.push({ t: end - m * MIN, lat: at.lat, lng: at.lng, sog });
  return pts;
}

/** `n` ships heard in the last minute within ~20 km of the sea point. */
const neighbours = (n: number) =>
  Array.from({ length: n }, (_, i) => vessel({ lat: SEA.lat + 0.1 + i * 0.01, updatedAt: NOW - MIN }));

describe('detectAisGaps', () => {
  it('flags a ship that went silent under way where others are still heard', () => {
    const dark = vessel({ updatedAt: NOW - 45 * MIN, speed: 11 });
    const events = detectAisGaps([dark, ...neighbours(5)], NOW, PORTS);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'AIS_GAP', mmsi: [dark.mmsi], confidence: 'low' });
  });

  it('raises confidence when coverage around the last fix is dense', () => {
    const dark = vessel({ updatedAt: NOW - 45 * MIN });
    expect(detectAisGaps([dark, ...neighbours(12)], NOW, PORTS)[0].confidence).toBe('medium');
  });

  it('treats silence without nearby receptions as a coverage gap, not an event', () => {
    const dark = vessel({ updatedAt: NOW - 45 * MIN });
    expect(detectAisGaps([dark, ...neighbours(2)], NOW, PORTS)).toEqual([]);
  });

  it('ignores short silences, stopped ships and ships near ports', () => {
    const short = vessel({ updatedAt: NOW - 10 * MIN });
    const stopped = vessel({ updatedAt: NOW - 45 * MIN, speed: 0.5 });
    const inPort = vessel({ updatedAt: NOW - 45 * MIN, lat: 0.05, lng: 0.05 });
    const nearPort = Array.from({ length: 5 }, () => vessel({ lat: 0.06, lng: 0.06, updatedAt: NOW - MIN }));
    expect(detectAisGaps([short, stopped, inPort, ...neighbours(5), ...nearPort], NOW, PORTS)).toEqual([]);
  });
});

describe('detectLoitering', () => {
  it('flags a tanker stopped for over two hours at sea', () => {
    const v = vessel({ type: 'tanker', speed: 0.3, track: track(NOW, 150, SEA, 0.3) });
    const [e] = detectLoitering([v], NOW, PORTS);
    expect(e).toMatchObject({ type: 'LOITERING', mmsi: [v.mmsi], confidence: 'medium' });
    expect(NOW - e.start).toBe(150 * MIN);
  });

  it('lowers confidence for ships declaring "at anchor"', () => {
    const v = vessel({ type: 'tanker', speed: 0.3, navStatus: 1, track: track(NOW, 150, SEA, 0.3) });
    expect(detectLoitering([v], NOW, PORTS)[0].confidence).toBe('low');
  });

  it('ignores short stops, moving ships, fishing vessels and moored ships', () => {
    const short = vessel({ speed: 0.3, track: track(NOW, 60, SEA, 0.3) });
    const moving = vessel({ track: [...track(NOW - 60 * MIN, 90, SEA, 0.3), ...track(NOW, 57, SEA, 9)] });
    const fishing = vessel({ type: 'fishing', speed: 0.3, track: track(NOW, 150, SEA, 0.3) });
    const moored = vessel({ navStatus: 5, speed: 0, track: track(NOW, 150, SEA, 0) });
    expect(detectLoitering([short, moving, fishing, moored], NOW, PORTS)).toEqual([]);
  });
});

describe('detectStsCandidates', () => {
  const B = { lat: SEA.lat + 0.002, lng: SEA.lng }; // ~220 m north

  it('flags two slow tankers side by side for 30+ minutes', () => {
    const a = vessel({ type: 'tanker', speed: 0.5, track: track(NOW, 60, SEA, 0.5) });
    const b = vessel({ type: 'tanker', speed: 0.4, ...B, track: track(NOW, 60, B, 0.4) });
    const events = detectStsCandidates([a, b], NOW, PORTS);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'STS_CANDIDATE', confidence: 'medium' });
    expect(events[0].mmsi.sort()).toEqual([a.mmsi, b.mmsi].sort());
  });

  it('needs at least one tanker', () => {
    const a = vessel({ speed: 0.5, track: track(NOW, 60, SEA, 0.5) });
    const b = vessel({ speed: 0.4, ...B, track: track(NOW, 60, B, 0.4) });
    expect(detectStsCandidates([a, b], NOW, PORTS)).toEqual([]);
  });

  it('ignores ships that only just met', () => {
    const far = { lat: SEA.lat + 0.2, lng: SEA.lng };
    const a = vessel({ type: 'tanker', speed: 0.5, track: track(NOW, 60, SEA, 0.5) });
    const b = vessel({ type: 'tanker', speed: 0.4, ...B, track: [...track(NOW - 15 * MIN, 45, far, 8), { t: NOW, ...B, sog: 0.4 }] });
    expect(detectStsCandidates([a, b], NOW, PORTS)).toEqual([]);
  });

  it('ignores pairs near a port', () => {
    const p1 = { lat: 0.01, lng: 0.01 };
    const p2 = { lat: 0.012, lng: 0.01 };
    const a = vessel({ type: 'tanker', speed: 0.5, ...p1, track: track(NOW, 60, p1, 0.5) });
    const b = vessel({ type: 'tanker', speed: 0.4, ...p2, track: track(NOW, 60, p2, 0.4) });
    expect(detectStsCandidates([a, b], NOW, PORTS)).toEqual([]);
  });
});

describe('pointAt', () => {
  it('returns the closest point within tolerance, else null', () => {
    const t = track(NOW, 30, SEA, 1);
    expect(pointAt(t, NOW - 14 * MIN, 5 * MIN)?.t).toBe(NOW - 15 * MIN);
    expect(pointAt(t, NOW - 120 * MIN, 5 * MIN)).toBeNull();
    expect(pointAt(undefined, NOW, MIN)).toBeNull();
  });
});
