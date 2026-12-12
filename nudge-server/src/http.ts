// HTTP API:
//   POST   /v1/devices  { token, platform: 'ios' | 'android' }  -> 204
//   DELETE /v1/devices  { token }                                -> 204 (token in the body, never the URL)
//   GET    /healthz                                              -> 200
// Request bodies, tokens and client IPs are never logged or stored beyond the in-memory rate limiter.
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { RateLimiter } from './ratelimit.ts';
import type { DeviceStore } from './store.ts';
import { parseRegistration, parseToken } from './validate.ts';

export const MAX_BODY_BYTES = 8 * 1024;

export interface HttpOptions {
  maxDevices: number;
  trustProxy: boolean;
  appKey: string | null;
  rateLimitPerMinute: number;
  now?: () => number;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(String(status));
    this.status = status;
  }
}

function send(res: ServerResponse, status: number, body = '', extra: Record<string, string> = {}): void {
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extra,
  });
  res.end(body);
}

function clientKey(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    // The right-most address is the one our own proxy saw; earlier ones are client-controlled.
    const xff = req.headers['x-forwarded-for'];
    const last = (Array.isArray(xff) ? xff.join(',') : xff ?? '').split(',').pop()?.trim();
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function keyMatches(given: string | string[] | undefined, expected: string): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const type = req.headers['content-type'] ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) throw new HttpError(415);
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > MAX_BODY_BYTES) throw new HttpError(413);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new HttpError(400);
  }
}

export function createHandler(store: DeviceStore, opts: HttpOptions): RequestListener {
  const limiter = new RateLimiter(opts.rateLimitPerMinute, 60_000, 50_000, opts.now);
  const now = opts.now ?? Date.now;

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const path = (req.url ?? '/').split('?')[0];

    if (path === '/healthz') {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '', { allow: 'GET, HEAD' });
      return send(res, 200, 'ok');
    }
    if (path !== '/v1/devices') return send(res, 404, 'not found');
    if (req.method !== 'POST' && req.method !== 'DELETE') return send(res, 405, '', { allow: 'POST, DELETE' });

    if (!limiter.hit(clientKey(req, opts.trustProxy))) return send(res, 429, 'slow down', { 'retry-after': '60' });
    if (opts.appKey && !keyMatches(req.headers['x-app-key'], opts.appKey)) return send(res, 401, 'unauthorized');

    const body = await readJson(req);
    if (req.method === 'POST') {
      const reg = parseRegistration(body);
      if (!reg) return send(res, 400, 'bad request');
      if (!store.upsert(reg.token, reg.platform, now(), opts.maxDevices)) return send(res, 503, 'full', { 'retry-after': '3600' });
      return send(res, 204);
    }
    const token = parseToken(body);
    if (!token) return send(res, 400, 'bad request');
    store.remove(token);
    return send(res, 204); // same answer whether or not it existed
  };

  return (req, res) => {
    handle(req, res).catch((e: unknown) => {
      if (res.headersSent) return res.destroy();
      if (e instanceof HttpError) {
        // Stop reading an oversized or unwanted body.
        send(res, e.status, e.status === 413 ? 'too large' : 'bad request', { connection: 'close' });
        return;
      }
      console.error('request failed:', e instanceof Error ? e.name : 'unknown');
      send(res, 500, 'error');
    });
  };
}
