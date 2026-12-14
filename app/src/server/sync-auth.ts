// Server only (Vercel functions in api/sync/*). Never import this from the app.
//
// Who a sync request belongs to. The server never takes an id from the app on trust:
// 1. The app sends its Aeries portal session cookies (never the password) to /api/sync/link.
// 2. The server opens one portal page with them, reads the student's ID off it and forgets the
//    cookies (nothing logged or stored).
// 3. It derives an opaque account key from portal host + student ID (an HMAC, so the database never
//    holds student IDs) and returns a signed token carrying that key.
// 4. /api/sync/todos only accepts that token.
import { allowedPortalUrl, relay, RelayError, type CookieJar } from '../core/portal-proxy';

export const TOKEN_TTL_SECONDS = 90 * 24 * 3600;

export class AuthError extends Error {
  constructor(
    public code: 'not-configured' | 'bad-portal' | 'signed-out' | 'no-student-id' | 'upstream' | 'bad-token' | 'expired',
    public httpStatus: number,
  ) {
    super(code);
  }
}

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  if (!secret || secret.length < 32) throw new AuthError('not-configured', 500);
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data)));
}

/**
 * The district part of the key. Each district has its own portal host, so the same student ID at
 * two districts gives two accounts. "<slug>.asp.aeries.net" is the same portal as "<slug>.aeries.net",
 * so both map to one district.
 */
export function districtOfHost(portalHost: string): string {
  return portalHost.toLowerCase().replace(/\.$/, '').replace(/\.asp\.aeries\.net$/, '.aeries.net');
}

/** The opaque, stable key for one student at one school district. */
export async function accountKey(secret: string, portalHost: string, studentId: string): Promise<string> {
  return b64url(await hmac(secret, `account|${districtOfHost(portalHost)}|${studentId.trim()}`));
}

export interface TokenClaims {
  a: string; // account key
  h: string; // portal host
  iat: number;
  exp: number;
}

export async function signToken(secret: string, account: string, portalHost: string, now = Date.now()): Promise<{ token: string; expiresAt: string }> {
  const iat = Math.floor(now / 1000);
  const claims: TokenClaims = { a: account, h: portalHost.toLowerCase(), iat, exp: iat + TOKEN_TTL_SECONDS };
  const body = b64url(enc.encode(JSON.stringify(claims)));
  const sig = b64url(await hmac(secret, `token|v1.${body}`));
  return { token: `v1.${body}.${sig}`, expiresAt: new Date(claims.exp * 1000).toISOString() };
}

export async function verifyToken(secret: string, token: string | null | undefined, now = Date.now()): Promise<TokenClaims> {
  const parts = (token ?? '').split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || token!.length > 1024) throw new AuthError('bad-token', 401);
  let ok = false;
  try {
    ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromB64url(parts[2]), enc.encode(`token|v1.${parts[1]}`));
  } catch (e) {
    if (e instanceof AuthError) throw e;
  }
  if (!ok) throw new AuthError('bad-token', 401);
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1]))) as TokenClaims;
  if (typeof claims.a !== 'string' || typeof claims.exp !== 'number') throw new AuthError('bad-token', 401);
  if (claims.exp * 1000 <= now) throw new AuthError('expired', 401);
  return claims;
}

/** The bearer token from an Authorization header. */
export function bearer(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  return m ? m[1] : null;
}

// ---- Reading the student's ID off the portal ------------------------------------------------

/** Page that shows the signed-in student's ID, relative to the portal base (e.g. .../student). */
export const IDENTITY_PAGE = 'Dashboard.aspx';

/**
 * The student's permanent ID (district-wide) from a portal page, or null. Every Aeries portal page
 * carries it in the header form as a hidden input (checked on a real portal, Dec 14 2026):
 *   <input name="ctl00$PID" type="hidden" id="ctl00_PID" class="MasterPID" value="123456789" />
 * Fallback: the student photo link in the header, StuPic.ashx?ID=123456789&...
 * For a parent account this is the student currently picked in the portal.
 */
export function parseStudentId(html: string): string | null {
  for (const tag of html.match(/<input\b[^>]*>/gi) ?? []) {
    if (!/\bid=["']ctl00_PID["']|\bclass=["'][^"']*\bMasterPID\b/i.test(tag)) continue;
    const v = /\bvalue=["']\s*([0-9]{1,15})\s*["']/i.exec(tag);
    if (v && v[1] !== '0') return v[1];
  }
  const pic = /StuPic\.ashx\?ID=([0-9]{1,15})\b/i.exec(html);
  return pic && pic[1] !== '0' ? pic[1] : null;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Opens the identity page with the app's portal cookies and returns portal host + student ID.
 * The cookies are only used for this one request (and its same-portal redirects).
 */
export async function studentFromPortal(portalBaseUrl: string, jar: CookieJar, fetchImpl: FetchLike): Promise<{ host: string; studentId: string }> {
  const base = allowedPortalUrl(portalBaseUrl);
  if (!base) throw new AuthError('bad-portal', 400);
  const page = new URL(`${base.pathname.replace(/\/+$/, '')}/${IDENTITY_PAGE}`, base.origin).toString();
  let res;
  try {
    res = await relay({ url: page, method: 'GET', jar }, fetchImpl, 15_000);
  } catch (e) {
    throw new AuthError(e instanceof RelayError && e.code === 'host-not-allowed' ? 'bad-portal' : 'upstream', 502);
  }
  // A dead session lands on the sign-in page (or off Aeries, for Google/Microsoft sign-in).
  const landed = allowedPortalUrl(res.url);
  if (!landed || landed.host !== base.host || /LoginParent\.aspx/i.test(landed.pathname) || res.status >= 400) {
    throw new AuthError('signed-out', 401);
  }
  const studentId = parseStudentId(res.body);
  if (!studentId) throw new AuthError('no-student-id', 422);
  return { host: base.host.toLowerCase(), studentId };
}
