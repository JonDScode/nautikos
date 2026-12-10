/**
 * HTML-safety helpers for markup built as strings (MapLibre popups use
 * `setHTML`, which does not escape anything).
 *
 * Every value that comes from an external feed — AIS ship names and
 * destinations, GDELT headlines, CVE text, etc. — is attacker-controlled:
 * anyone with an AIS transponder can broadcast a "ship name" containing
 * markup. Interpolate such values only through these helpers.
 */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

/** Escapes a value for use in HTML text or inside a quoted attribute. */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (c) => HTML_ESCAPES[c]);
}

/**
 * Returns a copy of a feature's properties with every string value
 * HTML-escaped. Numbers and booleans pass through unchanged so arithmetic
 * (`toFixed`, comparisons) keeps working.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function escapeProps(props: Record<string, unknown> | null | undefined): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: Record<string, any> = {};
  if (!props) return out;
  for (const [key, value] of Object.entries(props)) {
    out[key] = typeof value === 'string' ? escapeHtml(value) : value;
  }
  return out;
}

/**
 * Returns the URL escaped for an `href` when it is an absolute http(s) URL,
 * or '' otherwise (blocks `javascript:`, `data:` and relative URLs).
 */
export function safeUrl(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') return escapeHtml(url.href);
  } catch {
    /* not a valid absolute URL */
  }
  return '';
}

/** Accepts only hex / rgb(a) colours; anything else becomes `fallback`. */
export function safeColor(value: unknown, fallback = '#AAAAAA'): string {
  if (typeof value !== 'string') return fallback;
  return /^#[0-9a-fA-F]{3,8}$/.test(value) || /^rgba?\([\d\s.,%]+\)$/.test(value) ? value : fallback;
}

/**
 * Serialises data as the argument of an inline handler, e.g.
 * `onclick="fn(${jsArgAttr(obj)})"`. JSON is a valid JS literal, and
 * HTML-escaping it keeps quotes from closing the attribute; the browser
 * decodes the entities before the JS runs, so `fn` receives the original
 * values. Do not pass already-escaped strings.
 */
export function jsArgAttr(data: unknown): string {
  return escapeHtml(JSON.stringify(data ?? null));
}
