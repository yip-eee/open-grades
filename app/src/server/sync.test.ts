import { describe, expect, it } from 'vitest';
import { isNewer, type TodoChange } from '../core/todo-sync';
import { accountKey, parseStudentId, signToken, verifyToken } from './sync-auth';
import { handleLink, handleSync, type SyncEnv } from './sync-handlers';
import type { TodoStore } from './todo-db';

const SECRET = 'x'.repeat(48);
const SITE = 'https://open-grades.vercel.app';

/** In-memory stand-in for the Neon table, with the same rules as the SQL in todo-db.ts. */
function memoryStore(): TodoStore & { rows: Map<string, TodoChange & { seq: number; account: string }> } {
  const rows = new Map<string, TodoChange & { seq: number; account: string }>();
  let seq = 0;
  return {
    rows,
    async sync(account, since, changes) {
      for (const c of changes) {
        const key = `${account}/${c.id}`;
        const prev = rows.get(key);
        if (!prev || isNewer(c.updatedAt, prev.updatedAt)) rows.set(key, { ...c, account, seq: ++seq });
      }
      const out = [...rows.values()].filter((r) => r.account === account && r.seq > since).sort((a, b) => a.seq - b.seq);
      return {
        rows: out.map(({ seq: _, account: __, ...c }) => c),
        cursor: out.length ? out[out.length - 1].seq : since,
        more: false,
      };
    },
  };
}

/** A pretend Aeries portal: signed in when the cookie matches, with the student ID on the page. */
function portal(cookieToStudent: Record<string, string>) {
  const seen: { url: string; cookie: string }[] = [];
  const fetchImpl = async (url: string, init: RequestInit) => {
    const cookie = (init.headers as Record<string, string>).Cookie ?? '';
    seen.push({ url, cookie });
    const id = cookieToStudent[cookie];
    if (url.includes('LoginParent.aspx')) return new Response('<form>Sign in</form>', { status: 200 });
    if (!id) return new Response('', { status: 302, headers: { location: '/student/LoginParent.aspx' } });
    return new Response(`<html><div class="student-info"><span id="ctl00_MainContent_lblPermID">${id}</span></div></html>`, { status: 200 });
  };
  return { fetchImpl, seen };
}

function env(fetchImpl: SyncEnv['fetch'], store: TodoStore = memoryStore()): SyncEnv {
  return { secret: SECRET, store: () => store, fetch: fetchImpl };
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('tokens', () => {
  it('round-trips and refuses tampering and expiry', async () => {
    const { token } = await signToken(SECRET, 'acct', 'a.aeries.net', 0);
    expect((await verifyToken(SECRET, token, 1000)).a).toBe('acct');
    const [v, body, sig] = token.split('.');
    const forged = `${v}.${Buffer.from(JSON.stringify({ a: 'other', h: 'a.aeries.net', iat: 0, exp: 9e9 })).toString('base64url')}.${sig}`;
    await expect(verifyToken(SECRET, forged, 1000)).rejects.toMatchObject({ code: 'bad-token' });
    await expect(verifyToken('y'.repeat(48), token, 1000)).rejects.toMatchObject({ code: 'bad-token' });
    await expect(verifyToken(SECRET, `${v}.${body}.${sig}`, 200 * 24 * 3600 * 1000)).rejects.toMatchObject({ code: 'expired' });
  });

  it('account keys are stable per school + student and reveal neither', async () => {
    const k = await accountKey(SECRET, 'A.aeries.net', '123456');
    expect(k).toBe(await accountKey(SECRET, 'a.aeries.net', '123456'));
    expect(k).not.toBe(await accountKey(SECRET, 'b.aeries.net', '123456'));
    expect(k).not.toContain('123456');
  });
});

describe('POST /api/sync/link', () => {
  it('reads the student from the portal with the cookies and returns a token', async () => {
    const p = portal({ 'ASP.NET_SessionId=s1; .ASPXAUTH=a1': '123456' });
    const res = await handleLink(post('/api/sync/link', { portal: 'https://a.aeries.net/student', jar: { 'a.aeries.net': { 'ASP.NET_SessionId': 's1', '.ASPXAUTH': 'a1' } } }), env(p.fetchImpl));
    expect(res.status).toBe(200);
    const out = (await res.json()) as { token: string; account: string };
    expect(out.account).toBe(await accountKey(SECRET, 'a.aeries.net', '123456'));
    expect(p.seen.map((s) => s.url)).toEqual(['https://a.aeries.net/student/Dashboard.aspx']);
  });

  it('refuses a dead session, other hosts, and other sites calling it', async () => {
    const p = portal({});
    const dead = await handleLink(post('/api/sync/link', { portal: 'https://a.aeries.net/student', jar: { 'a.aeries.net': { x: 'y' } } }), env(p.fetchImpl));
    expect(dead.status).toBe(401);
    const evil = await handleLink(post('/api/sync/link', { portal: 'https://evil.example.com/student', jar: { 'evil.example.com': { x: 'y' } } }), env(p.fetchImpl));
    expect(evil.status).toBe(401); // the jar for a non-Aeries host is dropped before anything is fetched
    const evil2 = await handleLink(post('/api/sync/link', { portal: 'https://evil.example.com/student', jar: { 'a.aeries.net': { x: 'y' } } }), env(p.fetchImpl));
    expect(evil2.status).toBe(400);
    const cross = await handleLink(post('/api/sync/link', { portal: 'https://a.aeries.net/student', jar: {} }, { Origin: 'https://evil.example.com' }), env(p.fetchImpl));
    expect(cross.status).toBe(403);
    expect(p.seen.every((s) => s.url.startsWith('https://a.aeries.net/'))).toBe(true);
  });

  it('says so when it is not configured', async () => {
    const res = await handleLink(post('/api/sync/link', {}), { ...env(portal({}).fetchImpl), secret: undefined });
    expect(res.status).toBe(500);
  });
});

describe('POST /api/sync/todos', () => {
  const item = (id: string, updatedAt: string, title = id) => ({ id, updatedAt, deleted: false, todo: { title, done: false, createdAt: updatedAt, source: 'local' } });

  it('needs a valid token', async () => {
    const res = await handleSync(post('/api/sync/todos', { since: 0, changes: [] }), env(portal({}).fetchImpl));
    expect(res.status).toBe(401);
  });

  it("keeps each student's list apart and returns other devices' changes", async () => {
    const store = memoryStore();
    const e = env(portal({}).fetchImpl, store);
    const { token: alice } = await signToken(SECRET, 'alice', 'a.aeries.net');
    const { token: bob } = await signToken(SECRET, 'bob', 'a.aeries.net');
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

    const r1 = await handleSync(post('/api/sync/todos', { since: 0, changes: [item('t1', '2026-12-01T00:00:00.000Z')] }, auth(alice)), e);
    const o1 = (await r1.json()) as { cursor: number; changes: TodoChange[] };
    expect(o1.changes.map((c) => c.id)).toEqual(['t1']);

    const r2 = await handleSync(post('/api/sync/todos', { since: 0, changes: [] }, auth(bob)), e);
    expect(((await r2.json()) as { changes: unknown[] }).changes).toEqual([]);

    // Alice's other device: an older edit loses, a newer one wins.
    await handleSync(post('/api/sync/todos', { since: o1.cursor, changes: [item('t1', '2026-11-30T00:00:00.000Z', 'stale')] }, auth(alice)), e);
    expect(store.rows.get('alice/t1')!.todo!.title).toBe('t1');
    await handleSync(post('/api/sync/todos', { since: o1.cursor, changes: [{ id: 't1', updatedAt: '2026-12-02T00:00:00.000Z', deleted: true }] }, auth(alice)), e);
    expect(store.rows.get('alice/t1')!.deleted).toBe(true);
  });

  it('rejects a malformed body', async () => {
    const { token } = await signToken(SECRET, 'alice', 'a.aeries.net');
    const res = await handleSync(post('/api/sync/todos', { since: 0, changes: [{ id: 'x', updatedAt: 'nope' }] }, { Authorization: `Bearer ${token}` }), env(portal({}).fetchImpl));
    expect(res.status).toBe(400);
  });
});

describe('parseStudentId', () => {
  it('finds the ID in a label', () => {
    expect(parseStudentId('<span id="ctl00_MainContent_subHEADER_lblPermID">987654</span>')).toBe('987654');
    expect(parseStudentId('<td>Student ID:</td><td>  <b>123456</b></td>')).toBe('123456');
  });

  it('returns null when there is none', () => {
    expect(parseStudentId('<html>Welcome</html>')).toBeNull();
  });
});
