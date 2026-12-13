import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Store } from '../src/store.ts';
import { ANDROID_TOKEN, fakeD1, IOS_TOKEN } from './helpers.ts';

test('upsert refreshes instead of duplicating, and respects the device cap', async () => {
  const s = new Store(fakeD1());
  assert.equal(await s.upsert(IOS_TOKEN, 'ios', 1000, 1), true);
  assert.equal(await s.upsert(IOS_TOKEN, 'ios', 2000, 1), true);
  assert.equal(await s.upsert(ANDROID_TOKEN, 'android', 2000, 1), false);
  assert.equal(await s.count(), 1);
});

test('due, record (ok / retry / unregistered) and pruning in one batch', async () => {
  const db = fakeD1();
  const s = new Store(db);
  const dead = 'c'.repeat(64);
  await s.upsert(IOS_TOKEN, 'ios', 0, 10);
  await s.upsert(dead, 'ios', 0, 10);
  await s.upsert(ANDROID_TOKEN, 'android', 0, 10);
  assert.equal((await s.due(10 * 60_000, 10)).length, 3);
  const before = db.queries;
  const pruned = await s.record([
    { token: IOS_TOKEN, kind: 'ok', nextDueAt: 999_999_999 },
    { token: dead, kind: 'unregistered' },
    { token: ANDROID_TOKEN, kind: 'retry', nextDueAt: 5 },
  ], 1000, -1);
  assert.equal(db.queries - before, 1, 'one batch = one subrequest');
  assert.equal(pruned, 0);
  assert.equal(await s.count(), 2);
  const due = await s.due(10, 10);
  assert.deepEqual(due.map((d) => [d.token, d.failures]), [[ANDROID_TOKEN, 1]]);
});

test('stale devices are pruned', async () => {
  const s = new Store(fakeD1());
  await s.upsert(IOS_TOKEN, 'ios', 100, 10);
  await s.upsert(ANDROID_TOKEN, 'android', 500, 10);
  assert.equal(await s.record([], 1000, 200), 1);
  assert.equal(await s.count(), 1);
});

test('rate-limit counter and cache', async () => {
  const s = new Store(fakeD1());
  assert.equal(await s.hit('k', 0), 1);
  assert.equal(await s.hit('k', 1), 2);
  assert.equal(await s.hit('k', 60_000), 1);
  await s.cacheSet('x', 'v', 100);
  assert.deepEqual(await s.cacheGet(['x'], 50), { x: 'v' });
  assert.deepEqual(await s.cacheGet(['x'], 100), {});
});

test('devices table holds only token, platform and timestamps', async () => {
  const db = fakeD1();
  const cols = db.raw.prepare('PRAGMA table_info(devices)').all().map((c) => (c as { name: string }).name);
  assert.deepEqual(cols.sort(), ['created_at', 'failures', 'last_nudged_at', 'last_seen_at', 'next_due_at', 'platform', 'token']);
});
