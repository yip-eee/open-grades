// The web version's sign-in relay (api/aeries.ts on Vercel). Browsers can't talk to a school's Aeries
// portal directly (no CORS, no cross-site cookies), so the web app sends each portal request here and
// this code makes it from the server.
//
// Rules, because these requests carry students' school passwords:
// - Only https://*.aeries.net is reachable, on every redirect hop too. It is not an open proxy.
// - Nothing is logged or stored. The portal's cookies travel back to the browser in the response
//   and come back with the next request; the server keeps no state between requests.
// Pure TypeScript (no Node or React Native imports) so it runs in Vitest.

export const ALLOWED_PORTAL_SUFFIX = '.aeries.net';
export const MAX_REQUEST_BYTES = 256 * 1024;
export const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const MAX_REDIRECTS = 8;
const MAX_COOKIES_PER_HOST = 40;

const USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const CONTENT_TYPES = ['application/x-www-form-urlencoded', 'application/json; charset=utf-8'] as const;

/** host -> cookie name -> value */
export type CookieJar = Record<string, Record<string, string>>;

export interface RelayRequest {
  url: string;
  method: 'GET' | 'POST';
  body?: string;
  contentType?: (typeof CONTENT_TYPES)[number];
  jar?: CookieJar;
}

export interface RelayResponse {
  status: number;
  url: string;
  body: string;
  jar: CookieJar;
}

export class RelayError extends Error {
  constructor(
    public code: 'bad-request' | 'host-not-allowed' | 'too-many-redirects' | 'too-large' | 'upstream',
    public httpStatus: number,
  ) {
    super(code);
  }
}

/** The URL, if it is an https Aeries portal page we may call. */
export function allowedPortalUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!host.endsWith(ALLOWED_PORTAL_SUFFIX) || host.length <= ALLOWED_PORTAL_SUFFIX.length) return null;
  if (!/^[a-z0-9.-]+$/.test(host)) return null;
  return u;
}

/** Checks the JSON the browser sent. Throws RelayError('bad-request') when it doesn't fit. */
export function parseRelayRequest(input: unknown): RelayRequest {
  const bad = () => new RelayError('bad-request', 400);
  if (!input || typeof input !== 'object') throw bad();
  const o = input as Record<string, unknown>;
  if (typeof o.url !== 'string' || (o.method !== 'GET' && o.method !== 'POST')) throw bad();
  if (o.body !== undefined && typeof o.body !== 'string') throw bad();
  if (o.method === 'GET' && o.body) throw bad();
  if (o.contentType !== undefined && !CONTENT_TYPES.includes(o.contentType as never)) throw bad();
  return {
    url: o.url,
    method: o.method,
    body: o.body as string | undefined,
    contentType: o.contentType as RelayRequest['contentType'],
    jar: cleanJar(o.jar),
  };
}

/** Keeps only string cookies for allowed hosts, so the jar can't be used to smuggle anything. */
export function cleanJar(input: unknown): CookieJar {
  const jar: CookieJar = {};
  if (!input || typeof input !== 'object') return jar;
  for (const [host, cookies] of Object.entries(input as Record<string, unknown>)) {
    if (!allowedPortalUrl(`https://${host}/`) || !cookies || typeof cookies !== 'object') continue;
    const clean: Record<string, string> = {};
    for (const [name, value] of Object.entries(cookies as Record<string, unknown>).slice(0, MAX_COOKIES_PER_HOST)) {
      if (typeof value === 'string' && isCookieToken(name) && isCookieValue(value)) clean[name] = value;
    }
    jar[host.toLowerCase()] = clean;
  }
  return jar;
}

const isCookieToken = (s: string) => /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,128}$/.test(s);
const isCookieValue = (s: string) => s.length <= 4096 && !/[;\r\n]/.test(s);

export function cookieHeader(jar: CookieJar, host: string): string {
  const cookies = jar[host.toLowerCase()];
  if (!cookies) return '';
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

/** Applies Set-Cookie headers from `host` to the jar. Cookies are kept per host only (no Domain sharing). */
export function storeSetCookies(jar: CookieJar, host: string, setCookies: string[], now = Date.now()): void {
  const key = host.toLowerCase();
  const cookies = { ...(jar[key] ?? {}) };
  for (const header of setCookies) {
    const [pair, ...attrs] = header.split(';');
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!isCookieToken(name)) continue;
    let expired = false;
    for (const attr of attrs) {
      const [k, v = ''] = attr.split('=');
      const a = k.trim().toLowerCase();
      if (a === 'max-age' && Number(v.trim()) <= 0) expired = true;
      if (a === 'expires') {
        const t = Date.parse(v.trim());
        if (!Number.isNaN(t) && t <= now) expired = true;
      }
    }
    if (expired || !value) delete cookies[name];
    else if (isCookieValue(value)) cookies[name] = value;
  }
  jar[key] = Object.fromEntries(Object.entries(cookies).slice(-MAX_COOKIES_PER_HOST));
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** Makes one portal request from the server, following redirects by hand so every hop is checked. */
export async function relay(req: RelayRequest, fetchImpl: FetchLike, timeoutMs = 25_000): Promise<RelayResponse> {
  const jar: CookieJar = { ...(req.jar ?? {}) };
  let url = allowedPortalUrl(req.url);
  if (!url) throw new RelayError('host-not-allowed', 403);
  let method = req.method;
  let body = req.method === 'POST' ? (req.body ?? '') : undefined;
  let contentType = req.method === 'POST' ? req.contentType : undefined;
  const signal = AbortSignal.timeout(timeoutMs);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const headers: Record<string, string> = {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
    };
    const cookie = cookieHeader(jar, url.hostname);
    if (cookie) headers.Cookie = cookie;
    if (contentType) headers['Content-Type'] = contentType;

    let res: Response;
    try {
      res = await fetchImpl(url.toString(), { method, headers, body, redirect: 'manual', signal });
    } catch {
      throw new RelayError('upstream', 502);
    }
    storeSetCookies(jar, url.hostname, getSetCookies(res.headers));

    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      const next = allowedPortalUrl(new URL(location, url).toString());
      // A redirect off Aeries (e.g. to Google sign-in) is not followed: report where it went
      // without fetching it, like a browser that stopped there.
      if (!next) return { status: res.status, url: new URL(location, url).toString(), body: '', jar };
      if (res.status !== 307 && res.status !== 308) {
        method = 'GET';
        body = undefined;
        contentType = undefined;
      }
      url = next;
      continue;
    }

    const length = Number(res.headers.get('content-length') ?? 0);
    if (length > MAX_RESPONSE_BYTES) throw new RelayError('too-large', 502);
    const text = await res.text();
    if (text.length > MAX_RESPONSE_BYTES) throw new RelayError('too-large', 502);
    return { status: res.status, url: url.toString(), body: text, jar };
  }
  throw new RelayError('too-many-redirects', 502);
}

function getSetCookies(headers: Headers): string[] {
  const h = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof h.getSetCookie === 'function') return h.getSetCookie();
  const one = headers.get('set-cookie');
  return one ? [one] : [];
}
