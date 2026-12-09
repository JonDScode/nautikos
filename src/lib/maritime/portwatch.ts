/**
 * Chokepoint transit statistics from IMF PortWatch (keyless ArcGIS service).
 *
 * PortWatch counts daily vessel transits through 28 maritime chokepoints from
 * satellite AIS, published with a few days of lag. We compare the latest
 * 7-day average with the previous 365 days to flag disruptions (a sharp drop
 * in Bab el-Mandeb transits is the signal, not the number of ships nearby).
 *
 * Source: IMF PortWatch (portwatch.imf.org), UN Global Platform. CC BY 4.0.
 */

const ARCGIS = 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/ArcGIS/rest/services';
const DAILY = `${ARCGIS}/Daily_Chokepoints_Data/FeatureServer/0/query`;
const CATALOG = `${ARCGIS}/PortWatch_chokepoints_database/FeatureServer/0/query`;

const TTL_MS = 6 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type DisruptionLevel = 'NORMAL' | 'ELEVATED' | 'HIGH' | 'CRITICAL' | 'NO_DATA';

export interface ChokepointTransits {
  portid: string;
  name: string;
  lat: number;
  lng: number;
  /** Average daily transits over the latest 7 days. */
  recentAvg: number | null;
  /** Average daily transits over the 365 days before that week. */
  baselineAvg: number | null;
  /** Average daily tanker transits over the latest 7 days. */
  recentTankerAvg: number | null;
  /** Average daily transits Jan–Oct 2023, before the Red Sea crisis. */
  preCrisisAvg: number | null;
  /** (recent - baseline) / baseline, as a percentage. */
  changePct: number | null;
  changeVsPreCrisisPct: number | null;
  disruption: DisruptionLevel;
}

export interface PortWatchSnapshot {
  /** Latest day included in the data (YYYY-MM-DD). */
  asOf: string;
  chokepoints: ChokepointTransits[];
  fetchedAt: number;
}

/** Below this many transits a day, swings are noise rather than signal. */
const MIN_BASELINE_FOR_SIGNAL = 5;

/**
 * Classifies a change in daily transits. A collapse in traffic is the
 * disruption signal; a large surge (e.g. rerouting around the Cape) is
 * flagged as ELEVATED. Exported for tests.
 */
export function classifyDisruption(recent: number | null, baseline: number | null): DisruptionLevel {
  if (recent === null || baseline === null || baseline < MIN_BASELINE_FOR_SIGNAL) return 'NO_DATA';
  const change = (recent - baseline) / baseline;
  if (change <= -0.5) return 'CRITICAL';
  if (change <= -0.3) return 'HIGH';
  if (change <= -0.15 || change >= 0.5) return 'ELEVATED';
  return 'NORMAL';
}

const pctChange = (a: number | null, b: number | null): number | null =>
  a === null || b === null || b === 0 ? null : Math.round(((a - b) / b) * 1000) / 10;

const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function arcgisQuery(url: string, params: Record<string, string>): Promise<any[]> {
  const qs = new URLSearchParams({ f: 'json', ...params });
  const res = await fetch(`${url}?${qs}`, { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  if (!res.ok) throw new Error(`PortWatch HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`PortWatch: ${json.error.message || 'query failed'}`);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (json.features || []).map((f: any) => f.attributes);
}

async function averagesByPort(where: string): Promise<Map<string, { total: number; tanker: number }>> {
  const rows = await arcgisQuery(DAILY, {
    where,
    groupByFieldsForStatistics: 'portid',
    outStatistics: JSON.stringify([
      { statisticType: 'avg', onStatisticField: 'n_total', outStatisticFieldName: 'avg_total' },
      { statisticType: 'avg', onStatisticField: 'n_tanker', outStatisticFieldName: 'avg_tanker' },
    ]),
  });
  const out = new Map<string, { total: number; tanker: number }>();
  for (const r of rows) out.set(r.portid, { total: r.avg_total, tanker: r.avg_tanker });
  return out;
}

async function fetchSnapshot(): Promise<PortWatchSnapshot> {
  const [maxRows, catalog] = await Promise.all([
    arcgisQuery(DAILY, {
      where: '1=1',
      outStatistics: JSON.stringify([{ statisticType: 'max', onStatisticField: 'date', outStatisticFieldName: 'max_date' }]),
    }),
    arcgisQuery(CATALOG, { where: '1=1', outFields: 'portid,portname,lat,lon', returnGeometry: 'false' }),
  ]);
  const maxDate: string | undefined = maxRows[0]?.max_date;
  if (!maxDate || !/^\d{4}-\d{2}-\d{2}$/.test(maxDate)) throw new Error('PortWatch: no latest date');

  const end = Date.parse(`${maxDate}T00:00:00Z`);
  const recentStart = isoDay(end - 6 * DAY_MS);
  const baselineStart = isoDay(end - 371 * DAY_MS);
  const baselineEnd = isoDay(end - 7 * DAY_MS);

  const [recent, baseline, preCrisis] = await Promise.all([
    averagesByPort(`date >= DATE '${recentStart}' AND date <= DATE '${maxDate}'`),
    averagesByPort(`date >= DATE '${baselineStart}' AND date <= DATE '${baselineEnd}'`),
    averagesByPort(`date >= DATE '2023-01-01' AND date <= DATE '2023-10-31'`),
  ]);

  const r1 = (n: number | undefined) => (typeof n === 'number' ? Math.round(n * 10) / 10 : null);
  const chokepoints: ChokepointTransits[] = catalog
    .filter((c) => typeof c.lat === 'number' && typeof c.lon === 'number')
    .map((c) => {
      const recentAvg = r1(recent.get(c.portid)?.total);
      const baselineAvg = r1(baseline.get(c.portid)?.total);
      const preCrisisAvg = r1(preCrisis.get(c.portid)?.total);
      return {
        portid: c.portid,
        name: c.portname,
        lat: c.lat,
        lng: c.lon,
        recentAvg,
        baselineAvg,
        recentTankerAvg: r1(recent.get(c.portid)?.tanker),
        preCrisisAvg,
        changePct: pctChange(recentAvg, baselineAvg),
        changeVsPreCrisisPct: pctChange(recentAvg, preCrisisAvg),
        disruption: classifyDisruption(recentAvg, baselineAvg),
      };
    });

  return { asOf: maxDate, chokepoints, fetchedAt: Date.now() };
}

interface CacheState {
  snapshot: PortWatchSnapshot | null;
  inflight: Promise<PortWatchSnapshot | null> | null;
  lastFailureAt: number;
}
const g = globalThis as unknown as { __nautikosPortWatch?: CacheState };
const cache: CacheState = (g.__nautikosPortWatch ??= { snapshot: null, inflight: null, lastFailureAt: 0 });

/**
 * Cached PortWatch snapshot (refreshed every 6 h). On failure the previous
 * snapshot keeps being served; returns null only if none was ever fetched.
 */
export async function getPortWatchSnapshot(): Promise<PortWatchSnapshot | null> {
  const now = Date.now();
  const fresh = cache.snapshot && now - cache.snapshot.fetchedAt < TTL_MS;
  const coolingDown = now - cache.lastFailureAt < RETRY_AFTER_FAILURE_MS;
  if (fresh || coolingDown) return cache.snapshot;

  cache.inflight ??= fetchSnapshot()
    .then((snap) => {
      cache.snapshot = snap;
      return snap;
    })
    .catch((e) => {
      cache.lastFailureAt = Date.now();
      console.warn('[NAUTIKOS] PortWatch fetch failed:', e instanceof Error ? e.message : e);
      return cache.snapshot;
    })
    .finally(() => {
      cache.inflight = null;
    });
  return cache.inflight;
}
