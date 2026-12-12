import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openStore } from '../src/store.ts';
import { ANDROID_TOKEN, IOS_TOKEN } from './helpers.ts';

test('upsert, due, markNudged, remove', () => {
  const s = openStore(':memory:');
  assert.equal(s.upsert(IOS_TOKEN, 'ios', 1000, 10), true);
  assert.equal(s.upsert(IOS_TOKEN, 'ios', 2000, 10), true); // refresh, no duplicate
  assert.equal(s.count(), 1);
  const due = s.due(1000 + 10 * 60_000, 10);
  assert.equal(due.length, 1);
  assert.equal(due[0]!.lastSeenAt, 2000);
  s.markNudged(IOS_TOKEN, 5000, 10_000_000);
  assert.equal(s.due(9_000_000, 10).length, 0);
  s.remove(IOS_TOKEN);
  assert.equal(s.count(), 0);
});

test('refuses new devices when full but still refreshes existing ones', () => {
  const s = openStore(':memory:');
  assert.equal(s.upsert(IOS_TOKEN, 'ios', 1, 1), true);
  assert.equal(s.upsert(ANDROID_TOKEN, 'android', 1, 1), false);
  assert.equal(s.upsert(IOS_TOKEN, 'ios', 2, 1), true);
});

test('pruneStale removes devices that stopped re-registering', () => {
  const s = openStore(':memory:');
  s.upsert(IOS_TOKEN, 'ios', 100, 10);
  s.upsert(ANDROID_TOKEN, 'android', 500, 10);
  assert.equal(s.pruneStale(200), 1);
  assert.equal(s.count(), 1);
});

test('only stores token, platform and timestamps', () => {
  const s = openStore(':memory:');
  s.upsert(IOS_TOKEN, 'ios', 1, 10);
  const d = s.due(Number.MAX_SAFE_INTEGER, 1)[0]!;
  assert.deepEqual(Object.keys(d).sort(), ['createdAt', 'failures', 'lastNudgedAt', 'lastSeenAt', 'nextDueAt', 'platform', 'token']);
});
