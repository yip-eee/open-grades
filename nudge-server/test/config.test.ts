import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.ts';

const noFiles = () => { throw new Error('ENOENT'); };

test('defaults with no credentials', () => {
  const c = loadConfig({}, noFiles);
  assert.equal(c.port, 8080);
  assert.equal(c.intervalMinutes, 60);
  assert.equal(c.apns, null);
  assert.equal(c.fcm, null);
  assert.equal(c.trustProxy, false);
  assert.equal(c.fcmPriority, 'normal');
});

test('reads APNs key from file and FCM account from base64', () => {
  const sa = { project_id: 'p', client_email: 'e@p.iam.gserviceaccount.com', private_key: 'k' };
  const c = loadConfig({
    APNS_KEY_ID: 'ABC123DEFG', APNS_TEAM_ID: 'TEAM123456', APNS_BUNDLE_ID: 'com.x.y', APNS_KEY_PATH: '/k.p8',
    FCM_SERVICE_ACCOUNT_B64: Buffer.from(JSON.stringify(sa)).toString('base64'),
  }, (p) => (p === '/k.p8' ? 'PEM' : noFiles()));
  assert.equal(c.apns?.privateKeyPem, 'PEM');
  assert.equal(c.apns?.production, false);
  assert.equal(c.fcm?.project_id, 'p');
});

test('rejects unsafe or malformed values', () => {
  assert.throws(() => loadConfig({ NUDGE_INTERVAL_MINUTES: '5' }, noFiles));
  assert.throws(() => loadConfig({ PORT: 'abc' }, noFiles));
  assert.throws(() => loadConfig({ APP_KEY: 'short' }, noFiles));
  assert.throws(() => loadConfig({ TRUST_PROXY: 'maybe' }, noFiles));
  assert.throws(() => loadConfig({ FCM_SERVICE_ACCOUNT_B64: Buffer.from('{}').toString('base64') }, noFiles));
});
