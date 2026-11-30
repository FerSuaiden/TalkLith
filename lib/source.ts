/** Pure helpers for traffic sources (used in the browser and on the server). */

/** Where a visitor came from, normalized for the report ("google", "reddit.com", "utm:newsletter"). */
export function normalizeSource(input: { utmSource?: string | null; referrer?: string | null; self?: string }) {
  const utm = input.utmSource?.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
  if (utm) return 'utm:' + utm;
  if (!input.referrer) return 'direct';
  try {
    const host = new URL(input.referrer).hostname.replace(/^www\./, '').toLowerCase();
    if (!host || host === input.self) return 'direct';
    if (/(^|\.)google\./.test(host)) return 'google';
    if (/(^|\.)bing\.com$/.test(host)) return 'bing';
    if (/(^|\.)(t\.co|twitter\.com|x\.com)$/.test(host)) return 'x';
    if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(host)) return 'linkedin';
    if (/(^|\.)reddit\.com$/.test(host)) return 'reddit';
    if (/(^|\.)(facebook\.com|instagram\.com|l\.instagram\.com)$/.test(host)) return 'meta';
    if (/(^|\.)(tiktok\.com)$/.test(host)) return 'tiktok';
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'youtube';
    return host.slice(0, 60);
  } catch {
    return 'direct';
  }
}

/** Server-side check of a source sent by the browser: keep it only if it looks like one of ours. */
export const cleanSource = (v: unknown) => (typeof v === 'string' && /^[a-z0-9:._-]{1,64}$/.test(v) ? v : 'direct');
