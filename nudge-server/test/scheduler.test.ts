import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sender, SendResult } from '../src/apns.ts';
import { runOnce } from '../src/scheduler.ts';
import { openStore } from '../src/store.ts';
import { ANDROID_TOKEN, IOS_TOKEN } from './helpers.ts';

const MIN = 60_000;
const fake = (results: Record<string, SendResult>): Sender & { sent: string[] } => {
  const sent: string[] = [];
  return { sent, send: async (t) => { sent.push(t); return results[t] ?? 'ok'; }, close() {} };
};

test('nudges due devices, drops unregistered, backs off on retry', async () => {
  const store = openStore(':memory:');
  const dead = 'c'.repeat(64);
  const flaky = 'd'.repeat(64);
  for (const t of [IOS_TOKEN, dead, flaky]) store.upsert(t, 'ios', 0, 100);
  store.upsert(ANDROID_TOKEN, 'android', 0, 100);
  const ios = fake({ [dead]: 'unregistered', [flaky]: 'retry' });
  const android = fake({});
  const now = 10 * MIN;

  const stats = await runOnce(store, { ios, android }, { intervalMinutes: 60, staleDays: 30, now: () => now, random: () => 0.5 });
  assert.deepEqual(stats, { ok: 2, unregistered: 1, retry: 1, skipped: 0, pruned: 0 });
  assert.equal(store.count(), 3);

  const all = store.due(Number.MAX_SAFE_INTEGER, 10);
  const byToken = Object.fromEntries(all.map((d) => [d.token, d]));
  assert.equal(byToken[IOS_TOKEN]!.nextDueAt, now + 60 * MIN);
  assert.equal(byToken[IOS_TOKEN]!.lastNudgedAt, now);
  assert.equal(byToken[flaky]!.nextDueAt, now + 2 * MIN);
  assert.equal(byToken[flaky]!.failures, 1);

  // Nothing is due a minute later except nothing; the flaky one comes back after its backoff.
  const again = await runOnce(store, { ios, android }, { intervalMinutes: 60, staleDays: 30, now: () => now + 2 * MIN });
  assert.equal(again.retry, 1);
  assert.equal(store.due(Number.MAX_SAFE_INTEGER, 10).find((d) => d.token === flaky)!.nextDueAt, now + 2 * MIN + 4 * MIN);
});

test('unconfigured platform is skipped, not dropped', async () => {
  const store = openStore(':memory:');
  store.upsert(ANDROID_TOKEN, 'android', 0, 10);
  const stats = await runOnce(store, {}, { intervalMinutes: 60, staleDays: 30, now: () => 10 * MIN });
  assert.equal(stats.skipped, 1);
  assert.equal(store.count(), 1);
  assert.equal(store.due(10 * MIN, 10).length, 0);
});

test('prunes devices not seen for staleDays', async () => {
  const store = openStore(':memory:');
  store.upsert(IOS_TOKEN, 'ios', 0, 10);
  const stats = await runOnce(store, { ios: fake({}) }, { intervalMinutes: 60, staleDays: 1, now: () => 2 * 24 * 60 * MIN });
  assert.equal(stats.pruned, 1);
  assert.equal(store.count(), 0);
});

test('a throwing sender counts as retry', async () => {
  const store = openStore(':memory:');
  store.upsert(IOS_TOKEN, 'ios', 0, 10);
  const boom: Sender = { send: async () => { throw new Error('x'); }, close() {} };
  const stats = await runOnce(store, { ios: boom }, { intervalMinutes: 60, staleDays: 30, now: () => 10 * MIN });
  assert.equal(stats.retry, 1);
});
