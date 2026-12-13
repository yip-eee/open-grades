import assert from 'node:assert/strict';
import { createVerify } from 'node:crypto';
import { test } from 'node:test';
import { apnsSender, makeApnsJwt } from '../src/apns.ts';
import { fcmSender, fetchFcmAccessToken, parseServiceAccount } from '../src/fcm.ts';
import { ANDROID_TOKEN, ecKey, IOS_TOKEN, rsaKey } from './helpers.ts';

const ec = ecKey();
const rsa = rsaKey();
const apnsCfg = { keyId: 'KEYID12345', teamId: 'TEAMID1234', privateKeyPem: ec.pem, bundleId: 'io.github.yipeee.opengrades', production: false };
const part = (jwt: string, i: number) => JSON.parse(Buffer.from(jwt.split('.')[i]!, 'base64url').toString());
const verify = (jwt: string, key: Parameters<ReturnType<typeof createVerify>['verify']>[0]) => {
  const [h, c, sig] = jwt.split('.');
  const v = createVerify('SHA256');
  v.update(`${h}.${c}`);
  return v.verify(key, Buffer.from(sig!, 'base64url'));
};

type Call = { url: string; init: RequestInit };
const mock = (fn: (url: string) => Response) => {
  const calls: Call[] = [];
  const f = (async (url: string | URL, init?: RequestInit) => { calls.push({ url: String(url), init: init ?? {} }); return fn(String(url)); }) as typeof fetch;
  return { f, calls };
};

test('APNs JWT is a valid ES256 token', async () => {
  const jwt = await makeApnsJwt(apnsCfg, 1_700_000_000_000);
  assert.deepEqual(part(jwt, 0), { alg: 'ES256', typ: 'JWT', kid: 'KEYID12345' });
  assert.deepEqual(part(jwt, 1), { iss: 'TEAMID1234', iat: 1_700_000_000 });
  assert.ok(verify(jwt, { key: ec.publicKey, dsaEncoding: 'ieee-p1363' }));
});

test('APNs request shape', async () => {
  const { f, calls } = mock(() => new Response(null, { status: 200 }));
  assert.equal(await apnsSender(apnsCfg, 'JWT', { fetch: f, nowMs: 1_000_000, expirySeconds: 3600 }).send(IOS_TOKEN), 'ok');
  const { url, init } = calls[0]!;
  assert.equal(url, `https://api.sandbox.push.apple.com/3/device/${IOS_TOKEN}`);
  const h = init.headers as Record<string, string>;
  assert.equal(h.authorization, 'bearer JWT');
  assert.equal(h['apns-push-type'], 'background');
  assert.equal(h['apns-priority'], '5');
  assert.equal(h['apns-topic'], 'io.github.yipeee.opengrades');
  assert.equal(h['apns-expiration'], String(1000 + 3600));
  assert.deepEqual(JSON.parse(String(init.body)), { aps: { 'content-available': 1 } });
});

test('APNs error mapping', async () => {
  for (const [status, reason, want, rejected] of [
    [410, 'Unregistered', 'unregistered', false],
    [400, 'BadDeviceToken', 'unregistered', false],
    [400, 'DeviceTokenNotForTopic', 'unregistered', false],
    [429, 'TooManyRequests', 'retry', false],
    [503, 'ServiceUnavailable', 'retry', false],
    [403, 'ExpiredProviderToken', 'retry', true],
  ] as const) {
    const { f } = mock(() => Response.json({ reason }, { status }));
    const s = apnsSender(apnsCfg, 'JWT', { fetch: f, log: () => {} });
    assert.equal(await s.send(IOS_TOKEN), want, reason);
    assert.equal(s.jwtRejected, rejected);
  }
  const boom = (async () => { throw new TypeError('network'); }) as typeof fetch;
  assert.equal(await apnsSender(apnsCfg, 'JWT', { fetch: boom }).send(IOS_TOKEN), 'retry');
});

const sa = { project_id: 'open-grades', client_email: 'push@open-grades.iam.gserviceaccount.com', private_key: rsa.pem };

test('service account parsing', () => {
  assert.deepEqual(parseServiceAccount(JSON.stringify({ ...sa, type: 'service_account' })), sa);
  assert.equal(parseServiceAccount('{}'), null);
  assert.equal(parseServiceAccount('not json'), null);
  assert.equal(parseServiceAccount(undefined), null);
});

test('FCM OAuth assertion is signed RS256 and sent only to Google', async () => {
  const { f, calls } = mock(() => Response.json({ access_token: 'ya29.x', expires_in: 3600 }));
  const t = await fetchFcmAccessToken(sa, 0, f);
  assert.deepEqual(t, { token: 'ya29.x', expiresAt: 3300 * 1000 });
  assert.equal(calls[0]!.url, 'https://oauth2.googleapis.com/token');
  const form = new URLSearchParams(String(calls[0]!.init.body));
  assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const jwt = form.get('assertion')!;
  assert.equal(part(jwt, 1).scope, 'https://www.googleapis.com/auth/firebase.messaging');
  assert.ok(verify(jwt, rsa.publicKey));
});

test('FCM send shape and error mapping', async () => {
  const ok = mock(() => Response.json({ name: 'x' }));
  assert.equal(await fcmSender('open-grades', 'ya29.x', { fetch: ok.f, ttlSeconds: 3600 }).send(ANDROID_TOKEN), 'ok');
  assert.equal(ok.calls[0]!.url, 'https://fcm.googleapis.com/v1/projects/open-grades/messages:send');
  assert.deepEqual(JSON.parse(String(ok.calls[0]!.init.body)), {
    message: { token: ANDROID_TOKEN, data: { nudge: '1' }, android: { priority: 'normal', ttl: '3600s' } },
  });
  for (const [status, code, want] of [
    [404, 'UNREGISTERED', 'unregistered'],
    [400, 'INVALID_ARGUMENT', 'unregistered'],
    [403, 'SENDER_ID_MISMATCH', 'unregistered'],
    [429, 'QUOTA_EXCEEDED', 'retry'],
    [503, 'UNAVAILABLE', 'retry'],
    [401, 'THIRD_PARTY_AUTH_ERROR', 'retry'],
  ] as const) {
    const { f } = mock(() => Response.json({ error: { status: code, details: [{ errorCode: code }] } }, { status }));
    const s = fcmSender('open-grades', 't', { fetch: f, log: () => {} });
    assert.equal(await s.send(ANDROID_TOKEN), want, code);
    if (status === 401) assert.ok(s.tokenRejected);
  }
  // Wrong project / URL: a 404 without UNREGISTERED is not about the device.
  const notFound = mock(() => Response.json({ error: { status: 'NOT_FOUND' } }, { status: 404 }));
  assert.equal(await fcmSender('typo-project', 't', { fetch: notFound.f, log: () => {} }).send(ANDROID_TOKEN), 'retry');
  const html404 = mock(() => new Response('<html>not found</html>', { status: 404 }));
  assert.equal(await fcmSender('open-grades', 't', { fetch: html404.f, log: () => {} }).send(ANDROID_TOKEN), 'retry');
});
