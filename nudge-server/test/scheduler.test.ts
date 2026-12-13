import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BATCH, runOnce } from '../src/scheduler.ts';
import { Store } from '../src/store.ts';
import { ANDROID_TOKEN, ecKey, env, IOS_TOKEN, rsaKey } from './helpers.ts';

const MIN = 60_000;
const ec = ecKey();
const sa = JSON.stringify({ project_id: 'open-grades', client_email: 'p@open-grades.iam.gserviceaccount.com', private_key: rsaKey().pem });
const creds = { APNS_KEY: ec.pem, APNS_KEY_ID: 'KEYID12345', APNS_TEAM_ID: 'TEAMID1234', APNS_BUNDLE_ID: 'io.github.yipeee.opengrades', FCM_SERVICE_ACCOUNT: sa };

function pushMock(byToken: Record<string, number> = {}) {
  const calls: string[] = [];
  const f = (async (url: string | URL) => {
    const u = String(url);
    calls.push(u);
    if (u.startsWith('https://oauth2.googleapis.com/')) return Response.json({ access_token: 'ya29.x', expires_in: 3600 });
    const token = u.startsWith('https://api.') ? u.split('/').pop()! : '';
    const status = byToken[token] ?? 200;
    return status === 200 ? new Response(null, { status }) : Response.json({ reason: status === 410 ? 'Unregistered' : 'ServiceUnavailable' }, { status });
  }) as typeof fetch;
  return { f, calls };
}

test('nudges due devices, drops dead tokens, backs off on failure', async () => {
  const e = env(creds);
  const store = new Store(e.DB);
  const dead = 'c'.repeat(64);
  const flaky = 'd'.repeat(64);
  for (const t of [IOS_TOKEN, dead, flaky]) await store.upsert(t, 'ios', 0, 100);
  await store.upsert(ANDROID_TOKEN, 'android', 0, 100);
  const { f, calls } = pushMock({ [dead]: 410, [flaky]: 503 });
  const now = 10 * MIN;

  const stats = await runOnce(e, { now, fetch: f, random: () => 0.5, log: () => {} });
  assert.deepEqual(stats, { ok: 2, unregistered: 1, retry: 1, skipped: 0, pruned: 0 });
  assert.equal(await store.count(), 3);
  assert.equal(calls.filter((u) => u.includes('oauth2')).length, 1);

  const rows = Object.fromEntries(e.DB.raw.prepare('SELECT token, next_due_at, failures FROM devices').all().map((r) => {
    const x = r as { token: string; next_due_at: number; failures: number };
    return [x.token, x];
  }));
  assert.equal(rows[IOS_TOKEN]!.next_due_at, now + 60 * MIN);
  assert.equal(rows[flaky]!.next_due_at, now + 2 * MIN);
  assert.equal(rows[flaky]!.failures, 1);

  // Second run reuses cached credentials: no new OAuth call.
  const again = await runOnce(e, { now: now + 2 * MIN, fetch: f, log: () => {} });
  assert.equal(again.retry, 1);
  assert.equal(calls.filter((u) => u.includes('oauth2')).length, 1);
});

test('unconfigured platform is skipped, not dropped', async () => {
  const e = env();
  const store = new Store(e.DB);
  await store.upsert(ANDROID_TOKEN, 'android', 0, 10);
  const stats = await runOnce(e, { now: 10 * MIN, fetch: pushMock().f, log: () => {} });
  assert.equal(stats.skipped, 1);
  assert.equal(await store.count(), 1);
  assert.equal((await store.due(10 * MIN, 10)).length, 0);
});

test('stays inside the free plan subrequest limit (50) with a full batch', async () => {
  const e = env(creds);
  const store = new Store(e.DB);
  for (let i = 0; i < BATCH + 10; i++) {
    await store.upsert(i.toString(16).padStart(64, '0'), i % 2 ? 'ios' : 'android', 0, 1000);
  }
  // Make the android ones valid FCM-looking tokens isn't needed: tokens are only validated at the API.
  const { f, calls } = pushMock();
  e.DB.queries = 0;
  const stats = await runOnce(e, { now: 10 * MIN, fetch: f, log: () => {} });
  assert.equal(stats.ok, BATCH);
  const subrequests = calls.length + e.DB.queries;
  assert.ok(subrequests <= 50, `used ${subrequests} subrequests`);
});

test('stale devices are pruned on the cron pass', async () => {
  const e = env(creds);
  const store = new Store(e.DB);
  await store.upsert(IOS_TOKEN, 'ios', 0, 10);
  e.DB.raw.prepare('UPDATE devices SET next_due_at = ?').run(Number.MAX_SAFE_INTEGER);
  const stats = await runOnce(e, { now: 31 * 24 * 60 * MIN, fetch: pushMock().f, log: () => {} });
  assert.equal(stats.pruned, 1);
  assert.equal(await store.count(), 0);
});
