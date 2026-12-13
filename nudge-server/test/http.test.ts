import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle } from '../src/http.ts';
import { Store } from '../src/store.ts';
import { ANDROID_TOKEN, env, IOS_TOKEN } from './helpers.ts';

const req = (method: string, body?: unknown, headers: Record<string, string> = {}, path = '/v1/devices') =>
  new Request(`https://nudge.example${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

test('healthz and unknown paths', async () => {
  const e = env();
  const r = await handle(new Request('https://nudge.example/healthz'), e);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await handle(new Request('https://nudge.example/admin'), e)).status, 404);
  assert.equal((await handle(req('DELETE', undefined, {}, `/v1/devices/${IOS_TOKEN}`), e)).status, 404);
  assert.equal((await handle(req('GET'), e)).status, 405);
});

test('register and unregister', async () => {
  const e = env();
  const store = new Store(e.DB);
  assert.equal((await handle(req('POST', { token: IOS_TOKEN, platform: 'ios' }), e)).status, 204);
  assert.equal((await handle(req('POST', { token: ANDROID_TOKEN, platform: 'android' }), e)).status, 204);
  assert.equal(await store.count(), 2);
  assert.equal((await handle(req('DELETE', { token: IOS_TOKEN }), e)).status, 204);
  assert.equal(await store.count(), 1);
  assert.equal((await handle(req('DELETE', { token: 'b'.repeat(64) }), e)).status, 204, 'no oracle');
});

test('rejects bad input', async () => {
  const e = env();
  assert.equal((await handle(req('POST', { token: 'x', platform: 'ios' }), e)).status, 400);
  assert.equal((await handle(req('POST', '{not json'), e)).status, 400);
  assert.equal((await handle(req('POST', '{}', { 'content-type': 'text/plain' }), e)).status, 415);
  assert.equal((await handle(req('POST', { token: 'a'.repeat(20_000), platform: 'android' }), e)).status, 413);
});

test('rate limits per client and never stores the raw IP', async () => {
  const e = env({ RATE_LIMIT_PER_MINUTE: '2' });
  const body = { token: IOS_TOKEN, platform: 'ios' };
  assert.equal((await handle(req('POST', body), e, 0)).status, 204);
  assert.equal((await handle(req('POST', body), e, 1)).status, 204);
  const r = await handle(req('POST', body), e, 2);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '60');
  assert.equal((await handle(req('POST', body, { 'cf-connecting-ip': '198.51.100.1' }), e, 3)).status, 204, 'other clients unaffected');
  assert.equal((await handle(req('POST', body), e, 60_000)).status, 204, 'next minute resets');
  const dump = JSON.stringify(e.DB.raw.prepare('SELECT * FROM rate_limits').all());
  assert.ok(!dump.includes('203.0.113.7'));
});

test('app key is required when configured', async () => {
  const e = env({ APP_KEY: 'k'.repeat(32) });
  const body = { token: IOS_TOKEN, platform: 'ios' };
  assert.equal((await handle(req('POST', body), e)).status, 401);
  assert.equal((await handle(req('POST', body, { 'x-app-key': 'wrong' }), e)).status, 401);
  assert.equal((await handle(req('POST', body, { 'x-app-key': 'k'.repeat(32) }), e)).status, 204);
});

test('503 when full', async () => {
  const e = env({ MAX_DEVICES: '1' });
  assert.equal((await handle(req('POST', { token: IOS_TOKEN, platform: 'ios' }), e)).status, 204);
  assert.equal((await handle(req('POST', { token: ANDROID_TOKEN, platform: 'android' }), e)).status, 503);
});
