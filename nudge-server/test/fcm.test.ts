import assert from 'node:assert/strict';
import { createVerify } from 'node:crypto';
import { test } from 'node:test';
import { FcmSender } from '../src/fcm.ts';
import { ANDROID_TOKEN, rsaKey } from './helpers.ts';

const key = rsaKey();
const sa = { project_id: 'demo-proj', client_email: 'push@demo-proj.iam.gserviceaccount.com', private_key: key.pem };

type Call = { url: string; init: RequestInit };
function mockFetch(sendReply: () => Response) {
  const calls: Call[] = [];
  const f = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (String(url).startsWith('https://oauth2.googleapis.com/token')) {
      return Response.json({ access_token: 'ya29.test', expires_in: 3600 });
    }
    return sendReply();
  }) as typeof fetch;
  return { f, calls };
}

test('gets an OAuth token with a signed assertion and sends a data-only message', async () => {
  const { f, calls } = mockFetch(() => Response.json({ name: 'projects/demo-proj/messages/1' }));
  const sender = new FcmSender(sa, { fetch: f, ttlSeconds: 3600 });
  assert.equal(await sender.send(ANDROID_TOKEN), 'ok');
  assert.equal(await sender.send(ANDROID_TOKEN), 'ok');
  assert.equal(calls.filter((c) => c.url.includes('oauth2')).length, 1, 'access token is cached');

  const form = new URLSearchParams(String(calls[0]!.init.body));
  assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [h, c, sig] = form.get('assertion')!.split('.');
  const claims = JSON.parse(Buffer.from(c!, 'base64url').toString());
  assert.equal(claims.iss, sa.client_email);
  assert.equal(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging');
  const v = createVerify('SHA256');
  v.update(`${h}.${c}`);
  assert.ok(v.verify(key.publicKey, Buffer.from(sig!, 'base64url')));

  const send = calls[1]!;
  assert.equal(send.url, 'https://fcm.googleapis.com/v1/projects/demo-proj/messages:send');
  assert.equal((send.init.headers as Record<string, string>).authorization, 'Bearer ya29.test');
  assert.deepEqual(JSON.parse(String(send.init.body)), {
    message: { token: ANDROID_TOKEN, data: { nudge: '1' }, android: { priority: 'normal', ttl: '3600s' } },
  });
});

test('maps FCM errors', async () => {
  const err = (status: number, code: string) => () =>
    Response.json({ error: { status: code, details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: code }] } }, { status });
  for (const [status, code, want] of [
    [404, 'UNREGISTERED', 'unregistered'],
    [400, 'INVALID_ARGUMENT', 'unregistered'],
    [403, 'SENDER_ID_MISMATCH', 'unregistered'],
    [429, 'QUOTA_EXCEEDED', 'retry'],
    [503, 'UNAVAILABLE', 'retry'],
    [500, 'INTERNAL', 'retry'],
    [401, 'THIRD_PARTY_AUTH_ERROR', 'retry'],
  ] as const) {
    const { f } = mockFetch(err(status, code));
    assert.equal(await new FcmSender(sa, { fetch: f, log: () => {} }).send(ANDROID_TOKEN), want, code);
  }
});

test('never sends the assertion to a token_uri other than Google', async () => {
  const { f, calls } = mockFetch(() => Response.json({}));
  await new FcmSender({ ...sa, token_uri: 'https://evil.example/token' }, { fetch: f }).send(ANDROID_TOKEN);
  assert.ok(calls[0]!.url.startsWith('https://oauth2.googleapis.com/'));
});

test('network failure is a retry', async () => {
  const f = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
  assert.equal(await new FcmSender(sa, { fetch: f }).send(ANDROID_TOKEN), 'retry');
});
