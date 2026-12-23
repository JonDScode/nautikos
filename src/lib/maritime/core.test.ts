import { describe, expect, it } from 'vitest';
import { appendTrackPoint, applyAisMessage, shipCategory } from './ais';
import { distanceKm } from './geo';
import { portCongestion } from './index';
import { classifyDisruption } from './portwatch';
import { vesselIdKeys } from '../sanctions';
import { countryCodeFromPlace } from '../countries';
import { escapeHtml, jsArgAttr, safeColor, safeUrl } from '../html';

const NOW = Date.UTC(2026, 11, 23);

describe('applyAisMessage', () => {
  const pos = (r: Record<string, number>) => ({
    MessageType: 'PositionReport',
    MetaData: { MMSI: 123456789, ShipName: 'EVER GIVEN@@@@  ' },
    Message: { PositionReport: { Latitude: 30, Longitude: 32, Sog: 10, Cog: 90, TrueHeading: 88, NavigationalStatus: 0, ...r } },
  });

  it('parses a position report and strips AIS padding from names', () => {
    const v = applyAisMessage(undefined, pos({}), NOW)!;
    expect(v).toMatchObject({ mmsi: 123456789, name: 'EVER GIVEN', lat: 30, lng: 32, speed: 10, heading: 88, navStatus: 0 });
    expect(v.track).toHaveLength(1);
  });

  it('drops AIS "not available" sentinel values', () => {
    const v = applyAisMessage(undefined, pos({ Sog: 102.3, Cog: 360, TrueHeading: 511 }), NOW)!;
    expect(v.speed).toBeUndefined();
    expect(v.course).toBeUndefined();
    expect(v.heading).toBeUndefined();
    expect(applyAisMessage(undefined, pos({ Latitude: 91 }), NOW)).toBeNull();
  });

  it('merges static data (type, IMO, draught, length)', () => {
    const base = applyAisMessage(undefined, pos({}), NOW)!;
    const v = applyAisMessage(base, {
      MessageType: 'ShipStaticData',
      MetaData: { MMSI: 123456789 },
      Message: { ShipStaticData: { Name: 'EVER GIVEN', Type: 84, ImoNumber: 9811000, Destination: 'ROTTERDAM@@', MaximumStaticDraught: 14.5, Dimension: { A: 300, B: 100 } } },
    }, NOW)!;
    expect(v).toMatchObject({ type: 'tanker', imo: 9811000, destination: 'ROTTERDAM', draught: 14.5, length: 400, lat: 30 });
  });

  it('rejects messages without an MMSI', () => {
    expect(applyAisMessage(undefined, { MessageType: 'PositionReport' }, NOW)).toBeNull();
  });
});

describe('shipCategory', () => {
  it('maps AIS type codes', () => {
    expect(shipCategory(70)).toBe('cargo');
    expect(shipCategory(84)).toBe('tanker');
    expect(shipCategory(30)).toBe('fishing');
    expect(shipCategory(35)).toBe('military');
    expect(shipCategory(60)).toBe('passenger');
    expect(shipCategory(0)).toBe('unknown');
    expect(shipCategory(undefined)).toBe('unknown');
  });
});

describe('appendTrackPoint', () => {
  it('samples every 3 minutes unless the ship moved 1 km', () => {
    let t = appendTrackPoint(undefined, { t: NOW, lat: 0, lng: 0 });
    t = appendTrackPoint(t, { t: NOW + 60_000, lat: 0, lng: 0 });
    expect(t).toHaveLength(1);
    t = appendTrackPoint(t, { t: NOW + 90_000, lat: 0.02, lng: 0 }); // ~2 km
    expect(t).toHaveLength(2);
    t = appendTrackPoint(t, { t: NOW + 300_000, lat: 0.02, lng: 0 });
    expect(t).toHaveLength(3);
  });

  it('keeps only the last three hours', () => {
    let t = appendTrackPoint(undefined, { t: NOW, lat: 0, lng: 0 });
    t = appendTrackPoint(t, { t: NOW + 4 * 3_600_000, lat: 0, lng: 0 });
    expect(t.map((p) => p.t)).toEqual([NOW + 4 * 3_600_000]);
  });
});

describe('distanceKm', () => {
  it('matches known distances', () => {
    expect(distanceKm(0, 0, 0, 1)).toBeCloseTo(111.2, 0);
    expect(distanceKm(51.5, -0.13, 48.86, 2.35)).toBeCloseTo(343, -1); // London–Paris
  });
});

describe('classifyDisruption', () => {
  it('treats a collapse in transits as the disruption signal', () => {
    expect(classifyDisruption(10, 100)).toBe('CRITICAL');
    expect(classifyDisruption(65, 100)).toBe('HIGH');
    expect(classifyDisruption(80, 100)).toBe('ELEVATED');
    expect(classifyDisruption(95, 100)).toBe('NORMAL');
    expect(classifyDisruption(160, 100)).toBe('ELEVATED'); // rerouting surge
  });

  it('refuses to judge tiny or missing baselines', () => {
    expect(classifyDisruption(0, 3)).toBe('NO_DATA');
    expect(classifyDisruption(null, 100)).toBe('NO_DATA');
  });
});

describe('portCongestion', () => {
  it('needs both many anchored ships and a high anchored share', () => {
    expect(portCongestion(20, 5)).toBe('SEVERE');
    expect(portCongestion(10, 10)).toBe('CONGESTED');
    expect(portCongestion(20, 40)).toBe('NORMAL');
    expect(portCongestion(3, 0)).toBe('NORMAL');
  });
});

describe('vesselIdKeys', () => {
  it('extracts IMO and MMSI, skipping call signs', () => {
    expect(vesselIdKeys('352002470;3E2311;IMO9253325')).toEqual(['MMSI:352002470', 'IMO:9253325']);
    expect(vesselIdKeys('IMO 9934565')).toEqual(['IMO:9934565']);
    expect(vesselIdKeys('')).toEqual([]);
  });
});

describe('countryCodeFromPlace', () => {
  it('uses the trailing country name, not ISO substrings', () => {
    expect(countryCodeFromPlace('45 km SSW of Bam, Iran')).toBe('IR');
    expect(countryCodeFromPlace('Hindu Kush region, Afghanistan')).toBe('AF');
    expect(countryCodeFromPlace('10 km E of Fairbanks, Alaska')).toBeNull(); // contains "ir"
  });
});

describe('html helpers', () => {
  it('escapes markup and quotes', () => {
    expect(escapeHtml(`<img src=x onerror="alert('1')">`)).toBe('&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('only allows absolute http(s) URLs', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('/relative')).toBe('');
    expect(safeUrl('https://example.org/a?b="c"')).toBe('https://example.org/a?b=%22c%22');
  });

  it('only allows hex / rgb colours', () => {
    expect(safeColor('#FF0000')).toBe('#FF0000');
    expect(safeColor('red;background:url(x)')).toBe('#AAAAAA');
  });

  it('produces an attribute-safe JS argument', () => {
    const attr = jsArgAttr({ name: `x'); alert(1); ("` });
    expect(attr).not.toMatch(/["'<>]/);
  });
});
