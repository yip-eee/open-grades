// School directory for the Aeries student portal: every district we know of, plus helpers to
// search it and to turn any pasted portal link into a base URL.
// Pure TypeScript (no React Native) so it runs in Vitest.
import type { District } from '../types';
import { DIRECTORY, type DirectoryEntry } from './data';

export { DIRECTORY, type DirectoryEntry };

const STOP = new Set(['school', 'schools', 'district', 'the', 'of', 'and', 'sd']);

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Common words a student might type instead of the full district name.
const EXPAND: Record<string, string> = {
  usd: 'unified',
  uhsd: 'union high',
  hsd: 'high',
  esd: 'elementary',
  jusd: 'joint unified',
  juhsd: 'joint union high',
  coe: 'county office education',
  isd: 'independent',
  elem: 'elementary',
  mt: 'mount',
  st: 'saint',
};

function tokens(q: string): string[] {
  return fold(q)
    .split(' ')
    .flatMap((t) => (EXPAND[t] ? EXPAND[t].split(' ') : [t]))
    .filter((t) => t && !STOP.has(t));
}

/** "Fullerton Joint Union High School District" -> "fjuhsd" */
function initials(name: string): string {
  return fold(name)
    .split(' ')
    .map((w) => w[0])
    .join('');
}

interface Indexed {
  entry: DirectoryEntry;
  words: string[];
  slug: string; // portal subdomain, e.g. "fullertonjuhsd"
  abbr: string;
}

let index: Indexed[] | null = null;
function getIndex(): Indexed[] {
  if (!index) {
    index = DIRECTORY.map((entry) => {
      const text = [entry.name, ...(entry.aliases ?? []), entry.county ?? '', ...(entry.schools ?? [])].join(' ');
      return {
        entry,
        words: tokens(text).concat(tokens(text.replace(/mount/gi, 'mt'))),
        slug: hostSlug(entry.baseUrl),
        abbr: initials(entry.name),
      };
    });
  }
  return index;
}

function hostSlug(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname.split('.')[0].toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Finds districts for what the student typed: a district or city name, an abbreviation
 * ("FJUHSD", "SAUSD"), a county, or the portal's subdomain. Best match first.
 */
export function searchDistricts(query: string, limit = 25): DirectoryEntry[] {
  const raw = fold(query).replace(/ /g, '');
  const qs = tokens(query);
  if (!raw) return [];
  const scored: { e: DirectoryEntry; score: number }[] = [];
  for (const it of getIndex()) {
    let score = 0;
    if (it.slug === raw) score += 100;
    else if (it.slug.startsWith(raw) && raw.length >= 3) score += 40;
    if (it.abbr === raw) score += 80;
    let all = qs.length > 0;
    for (const q of qs) {
      const exact = it.words.includes(q);
      const prefix = !exact && it.words.some((w) => w.startsWith(q));
      if (exact) score += 10;
      else if (prefix) score += 6;
      else all = false;
    }
    if (all) score += 20;
    else if (score < 40) continue; // every typed word must match, unless the slug/abbreviation did
    if (fold(it.entry.name).startsWith(fold(query))) score += 5;
    scored.push({ e: it.entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, limit).map((s) => s.e);
}

// Pages that can appear at the end of a portal link people copy from their browser.
const PAGE = /\/(LoginParent|Default|Dashboard|GradebookSummary|GradebookDetails|ClassSummary|StudentProfile|Attendance|LostPassword|CreateParentAccount|Login)\.aspx$/i;

/**
 * Turns what someone pasted or typed into a portal base URL, or null if it can't be one.
 *   "fullertonjuhsd"                                   -> https://fullertonjuhsd.aeries.net/student
 *   "fullertonjuhsd.aeries.net"                        -> https://fullertonjuhsd.aeries.net/student
 *   "https://x.aeries.net/student/LoginParent.aspx?..." -> https://x.aeries.net/student
 *   "https://portal.mydistrict.org/parent/Default.aspx" -> https://portal.mydistrict.org/parent
 * Only https is allowed: passwords must never travel in the clear.
 */
export function normalizePortalUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (/^[a-z0-9-]+$/i.test(s)) s = `${s}.aeries.net`; // bare subdomain
  if (/^http:\/\//i.test(s)) s = s.replace(/^http:/i, 'https:');
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return null;
  let path = url.pathname.replace(/\/+$/, '');
  path = path.replace(PAGE, '');
  // Widgets/ClassSummary/... and similar deep links: keep what comes before them.
  path = path.replace(/\/(Widgets|api|GeneralFunctions\.asmx)\/.*$/i, '');
  if (!path) path = host.endsWith('.aeries.net') ? '/student' : '';
  return `https://${host}${path}`;
}

/** True for portals hosted by Aeries itself (*.aeries.net). */
export function isAeriesHosted(baseUrl: string): boolean {
  try {
    const h = new URL(baseUrl).hostname.toLowerCase();
    return h === 'aeries.net' || h.endsWith('.aeries.net');
  } catch {
    return false;
  }
}

export function toDistrict(e: DirectoryEntry): District {
  return { id: e.id, name: e.name, portal: 'aeries', baseUrl: e.baseUrl };
}

/** A district the student added by URL because it isn't in the directory. */
export function customDistrict(baseUrl: string, name?: string): District {
  const host = new URL(baseUrl).hostname.toLowerCase();
  return { id: `custom:${host}${new URL(baseUrl).pathname}`, name: name?.trim() || host, portal: 'aeries', baseUrl };
}

export function findByBaseUrl(baseUrl: string): DirectoryEntry | undefined {
  const want = normalizePortalUrl(baseUrl);
  if (!want) return undefined;
  const slug = hostSlug(want);
  return DIRECTORY.find((e) => e.baseUrl === want || (isAeriesHosted(want) && hostSlug(e.baseUrl) === slug));
}
