import assert from 'node:assert/strict';
import { createVerify } from 'node:crypto';
import { createServer, type Http2Server, type IncomingHttpHeaders } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { ApnsSender } from '../src/apns.ts';
import { ecKey, IOS_TOKEN } from './helpers.ts';

const key = ecKey();
let server: Http2Server;
let origin: string;
let reply: { status: number; reason?: string } = { status: 200 };
const seen: { headers: IncomingHttpHeaders; body: string }[] = [];

before(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seen.push({ headers: req.headers, body });
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(reply.reason ? JSON.stringify({ reason: reply.reason }) : '');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const cfg = { keyId: 'KEYID12345', teamId: 'TEAMID1234', privateKeyPem: key.pem, bundleId: 'com.example.app', production: false };

test('sends a background push with a valid ES256 JWT', async () => {
  reply = { status: 200 };
  const sender = new ApnsSender(cfg, { origin, now: () => 1_700_000_000_000 });
  assert.equal(await sender.send(IOS_TOKEN), 'ok');
  sender.close();
  const { headers, body } = seen.at(-1)!;
  assert.equal(headers[':path'], `/3/device/${IOS_TOKEN}`);
  assert.equal(headers['apns-push-type'], 'background');
  assert.equal(headers['apns-priority'], '5');
  assert.equal(headers['apns-topic'], 'com.example.app');
  assert.deepEqual(JSON.parse(body), { aps: { 'content-available': 1 } });

  const jwt = String(headers.authorization).replace(/^bearer /, '');
  const [h, c, sig] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h!, 'base64url').toString()), { alg: 'ES256', typ: 'JWT', kid: 'KEYID12345' });
  assert.deepEqual(JSON.parse(Buffer.from(c!, 'base64url').toString()), { iss: 'TEAMID1234', iat: 1_700_000_000 });
  const v = createVerify('SHA256');
  v.update(`${h}.${c}`);
  assert.ok(v.verify({ key: key.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig!, 'base64url')));
});

test('maps APNs errors', async () => {
  const sender = new ApnsSender(cfg, { origin, log: () => {} });
  for (const [status, reason, want] of [
    [410, 'Unregistered', 'unregistered'],
    [400, 'BadDeviceToken', 'unregistered'],
    [400, 'DeviceTokenNotForTopic', 'unregistered'],
    [429, 'TooManyRequests', 'retry'],
    [503, 'ServiceUnavailable', 'retry'],
    [403, 'ExpiredProviderToken', 'retry'],
  ] as const) {
    reply = { status, reason };
    assert.equal(await sender.send(IOS_TOKEN), want, `${status} ${reason}`);
  }
  sender.close();
});

test('reuses the JWT for 50 minutes, then refreshes', async () => {
  reply = { status: 200 };
  let t = 1_700_000_000_000;
  const sender = new ApnsSender(cfg, { origin, now: () => t });
  await sender.send(IOS_TOKEN);
  const first = seen.at(-1)!.headers.authorization;
  t += 49 * 60_000;
  await sender.send(IOS_TOKEN);
  assert.equal(seen.at(-1)!.headers.authorization, first);
  t += 2 * 60_000;
  await sender.send(IOS_TOKEN);
  assert.notEqual(seen.at(-1)!.headers.authorization, first);
  sender.close();
});

test('network failure is a retry, not a crash', async () => {
  const sender = new ApnsSender(cfg, { origin: 'http://127.0.0.1:1' });
  assert.equal(await sender.send(IOS_TOKEN), 'retry');
  sender.close();
});
