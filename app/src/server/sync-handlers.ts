// Server only. The logic behind api/sync/link.ts and api/sync/todos.ts, kept here so it can be
// tested without Vercel. Never log request bodies: /link carries portal session cookies.
import { cleanJar, MAX_REQUEST_BYTES } from '../core/portal-proxy';
import { LIMITS, parseSyncRequest, SyncFormatError, type SyncResponse } from '../core/todo-sync';
import { accountKey, AuthError, bearer, signToken, studentFromPortal, verifyToken } from './sync-auth';
import type { TodoStore } from './todo-db';

export interface SyncEnv {
  secret: string | undefined;
  store: () => TodoStore;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
}

const HEADERS = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

/** Browsers may only call from this site's own pages. The phone app sends no Origin. */
function badOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

async function readJson(request: Request, max: number): Promise<unknown> {
  const raw = await request.text();
  if (raw.length > max) throw new SyncFormatError('too-large');
  return JSON.parse(raw);
}

function fail(e: unknown): Response {
  if (e instanceof AuthError) return json(e.httpStatus, { error: e.code });
  if (e instanceof SyncFormatError) return json(e.message === 'too-large' ? 413 : 400, { error: 'bad-request', field: e.message });
  if (e instanceof SyntaxError) return json(400, { error: 'bad-request' });
  return json(500, { error: 'server' });
}

/**
 * POST /api/sync/link  { portal: "https://x.aeries.net/student", jar: { "x.aeries.net": { name: value } } }
 *   -> { token, expiresAt, account }
 */
export async function handleLink(request: Request, env: SyncEnv): Promise<Response> {
  if (badOrigin(request)) return json(403, { error: 'origin' });
  try {
    if (!env.secret) throw new AuthError('not-configured', 500);
    const body = (await readJson(request, MAX_REQUEST_BYTES)) as { portal?: unknown; jar?: unknown } | null;
    if (!body || typeof body.portal !== 'string') throw new SyncFormatError('portal');
    const jar = cleanJar(body.jar);
    if (!Object.values(jar).some((c) => Object.keys(c).length)) throw new AuthError('signed-out', 401);
    const { host, studentId } = await studentFromPortal(body.portal, jar, env.fetch);
    const account = await accountKey(env.secret, host, studentId);
    const { token, expiresAt } = await signToken(env.secret, account, host);
    return json(200, { token, expiresAt, account });
  } catch (e) {
    return fail(e);
  }
}

/** POST /api/sync/todos  Authorization: Bearer <token>  { since, changes } -> SyncResponse */
export async function handleSync(request: Request, env: SyncEnv): Promise<Response> {
  if (badOrigin(request)) return json(403, { error: 'origin' });
  try {
    if (!env.secret) throw new AuthError('not-configured', 500);
    const claims = await verifyToken(env.secret, bearer(request.headers.get('authorization')));
    const req = parseSyncRequest(await readJson(request, LIMITS.requestBytes));
    const out = await env.store().sync(claims.a, req.since, req.changes);
    const res: SyncResponse & { full?: boolean } = { cursor: out.cursor, changes: out.rows, more: out.more, ...(out.full ? { full: true } : {}) };
    return json(200, res);
  } catch (e) {
    return fail(e);
  }
}
