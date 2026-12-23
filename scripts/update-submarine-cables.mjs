// Refreshes public/data/submarine-cables.json from TeleGeography's public
// Submarine Cable Map dataset. Usage: node scripts/update-submarine-cables.mjs
import { writeFile } from 'node:fs/promises';

const URL_GEO = 'https://raw.githubusercontent.com/telegeography/www.submarinecablemap.com/master/web/public/api/v3/cable/cable-geo.json';
const OUTPUT = new URL('../public/data/submarine-cables.json', import.meta.url);

const res = await fetch(URL_GEO, { signal: AbortSignal.timeout(60_000) });
if (!res.ok) throw new Error(`TeleGeography HTTP ${res.status}`);
const json = await res.json();
json.features = json.features.map((f) => ({
  ...f,
  properties: { ...f.properties, color: f.properties.color || '#4FC3F7' },
}));
await writeFile(OUTPUT, JSON.stringify(json));
console.log(`Wrote ${json.features.length} cables to ${OUTPUT.pathname}`);
