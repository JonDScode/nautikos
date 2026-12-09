/**
 * Country-name helpers for free-text place strings (e.g. USGS earthquakes).
 * Only the countries tracked by /api/country-risk are listed.
 */
const COUNTRY_NAMES: Record<string, string> = {
  ukraine: 'UA', russia: 'RU', israel: 'IL', palestine: 'PS', syria: 'SY', yemen: 'YE',
  myanmar: 'MM', sudan: 'SD', afghanistan: 'AF', 'north korea': 'KP', iran: 'IR',
  china: 'CN', taiwan: 'TW', venezuela: 'VE', haiti: 'HT', lebanon: 'LB', pakistan: 'PK',
  somalia: 'SO', libya: 'LY', ethiopia: 'ET',
};
/** "45 km SSW of Bam, Iran" → "IR". Exported for tests. */
export function countryCodeFromPlace(place: string): string | null {
  const last = place.split(',').pop()?.trim().toLowerCase();
  if (!last) return null;
  return COUNTRY_NAMES[last] ?? COUNTRY_NAMES[last.replace(/ region$/, '')] ?? null;
}

