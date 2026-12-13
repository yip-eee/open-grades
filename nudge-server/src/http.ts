// HTTP API:
//   POST   /v1/devices  { token, platform: 'ios' | 'android' }  -> 204
//   DELETE /v1/devices  { token }                                -> 204 (token in the body, never the URL)
//   GET    /healthz                                              -> 200
// Request bodies, tokens and client IPs are never logged. IPs are only kept as salted hashes
// in a per-minute counter that is deleted after two minutes.
import { settings, type Env } from './env.ts';
import { sha256Hex } from './jwt.ts';
import { Store } from './store.ts';
import { parseRegistration, parseToken } from './validate.ts';

export const MAX_BODY_BYTES = 8 * 1024;

const BASE_HEADERS = {
  'content-type': 'text/plain; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function reply(status: number, body: string | null = null, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...BASE_HEADERS, ...extra } });
}

function keyMatches(given: string | null, expected: string): boolean {
  if (given === null || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function readJson(req: Request): Promise<unknown | Response> {
  if (!/^application\/json\s*(;|$)/i.test(req.headers.get('content-type') ?? '')) return reply(415, 'bad request');
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return reply(413, 'too large');
  if (!req.body) return reply(400, 'bad request');
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return reply(413, 'too large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return reply(400, 'bad request');
  }
}

/** Random salt kept in D1 so hashed IPs can't be reversed by hashing every IPv4 address. */
async function salt(store: Store, now: number): Promise<string> {
  const c = await store.cacheGet(['ip_salt'], now);
  if (c.ip_salt) return c.ip_salt;
  const s = crypto.randomUUID();
  await store.cacheSet('ip_salt', s, now + 7 * 24 * 60 * 60_000);
  return s;
}

export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const path = new URL(req.url).pathname;
  if (path === '/healthz') {
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, null, { allow: 'GET, HEAD' });
    return reply(200, 'ok');
  }
  if (path !== '/v1/devices') return reply(404, 'not found');
  if (req.method !== 'POST' && req.method !== 'DELETE') return reply(405, null, { allow: 'POST, DELETE' });

  const s = settings(env);
  const store = new Store(env.DB);

  // Cloudflare sets CF-Connecting-IP itself; clients can't spoof it.
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const key = (await sha256Hex(`${await salt(store, now)}|${ip}`)).slice(0, 32);
  if ((await store.hit(key, now)) > s.rateLimitPerMinute) return reply(429, 'slow down', { 'retry-after': '60' });
  if (s.appKey && !keyMatches(req.headers.get('x-app-key'), s.appKey)) return reply(401, 'unauthorized');

  const body = await readJson(req);
  if (body instanceof Response) return body;

  if (req.method === 'POST') {
    const reg = parseRegistration(body);
    if (!reg) return reply(400, 'bad request');
    if (!(await store.upsert(reg.token, reg.platform, now, s.maxDevices))) return reply(503, 'full', { 'retry-after': '3600' });
    return reply(204);
  }
  const token = parseToken(body);
  if (!token) return reply(400, 'bad request');
  await store.remove(token);
  return reply(204); // same answer whether or not it existed
}
