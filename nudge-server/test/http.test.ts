import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createHandler, type HttpOptions } from '../src/http.ts';
import { openStore, type DeviceStore } from '../src/store.ts';
import { ANDROID_TOKEN, IOS_TOKEN } from './helpers.ts';

async function start(opts: Partial<HttpOptions> = {}) {
  const store = openStore(':memory:');
  const server = createServer(createHandler(store, { maxDevices: 100, trustProxy: false, appKey: null, rateLimitPerMinute: 1000, ...opts }));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { store, server, base };
}

const json = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});

let s: { store: DeviceStore; server: Server; base: string };
before(async () => { s = await start(); });
after(() => { s.server.close(); });

test('healthz', async () => {
  const r = await fetch(`${s.base}/healthz`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});

test('register and unregister', async () => {
  assert.equal((await fetch(`${s.base}/v1/devices`, json('POST', { token: IOS_TOKEN, platform: 'ios' }))).status, 204);
  assert.equal((await fetch(`${s.base}/v1/devices`, json('POST', { token: ANDROID_TOKEN, platform: 'android' }))).status, 204);
  assert.equal(s.store.count(), 2);
  assert.equal((await fetch(`${s.base}/v1/devices`, json('DELETE', { token: IOS_TOKEN }))).status, 204);
  assert.equal(s.store.count(), 1);
  // Unknown token gets the same answer.
  assert.equal((await fetch(`${s.base}/v1/devices`, json('DELETE', { token: 'b'.repeat(64) }))).status, 204);
});

test('rejects bad input', async () => {
  const url = `${s.base}/v1/devices`;
  assert.equal((await fetch(url, json('POST', { token: 'x', platform: 'ios' }))).status, 400);
  assert.equal((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{not json' })).status, 400);
  assert.equal((await fetch(url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415);
  assert.equal((await fetch(url, json('POST', { token: 'a'.repeat(20_000), platform: 'android' }))).status, 413);
  assert.equal((await fetch(url, { method: 'GET' })).status, 405);
  assert.equal((await fetch(`${s.base}/v1/devices/${IOS_TOKEN}`, { method: 'DELETE' })).status, 404);
  assert.equal((await fetch(`${s.base}/admin`)).status, 404);
});

test('rate limits per client', async () => {
  const t = await start({ rateLimitPerMinute: 2 });
  const body = json('POST', { token: IOS_TOKEN, platform: 'ios' });
  assert.equal((await fetch(`${t.base}/v1/devices`, body)).status, 204);
  assert.equal((await fetch(`${t.base}/v1/devices`, body)).status, 204);
  const r = await fetch(`${t.base}/v1/devices`, body);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '60');
  t.server.close();
});

test('X-Forwarded-For is ignored unless TRUST_PROXY', async () => {
  const t = await start({ rateLimitPerMinute: 1 });
  const b = (ip: string) => json('POST', { token: IOS_TOKEN, platform: 'ios' }, { 'x-forwarded-for': ip });
  assert.equal((await fetch(`${t.base}/v1/devices`, b('1.1.1.1'))).status, 204);
  assert.equal((await fetch(`${t.base}/v1/devices`, b('2.2.2.2'))).status, 429);
  t.server.close();
  const p = await start({ rateLimitPerMinute: 1, trustProxy: true });
  assert.equal((await fetch(`${p.base}/v1/devices`, b('1.1.1.1'))).status, 204);
  assert.equal((await fetch(`${p.base}/v1/devices`, b('9.9.9.9, 2.2.2.2'))).status, 204);
  assert.equal((await fetch(`${p.base}/v1/devices`, b('2.2.2.2'))).status, 429);
  p.server.close();
});

test('app key is required when configured', async () => {
  const t = await start({ appKey: 'k'.repeat(32) });
  const body = { token: IOS_TOKEN, platform: 'ios' };
  assert.equal((await fetch(`${t.base}/v1/devices`, json('POST', body))).status, 401);
  assert.equal((await fetch(`${t.base}/v1/devices`, json('POST', body, { 'x-app-key': 'wrong' }))).status, 401);
  assert.equal((await fetch(`${t.base}/v1/devices`, json('POST', body, { 'x-app-key': 'k'.repeat(32) }))).status, 204);
  t.server.close();
});

test('503 when the store is full', async () => {
  const t = await start({ maxDevices: 1 });
  assert.equal((await fetch(`${t.base}/v1/devices`, json('POST', { token: IOS_TOKEN, platform: 'ios' }))).status, 204);
  assert.equal((await fetch(`${t.base}/v1/devices`, json('POST', { token: ANDROID_TOKEN, platform: 'android' }))).status, 503);
  t.server.close();
});
