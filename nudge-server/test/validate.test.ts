import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRegistration, parseToken } from '../src/validate.ts';
import { ANDROID_TOKEN, IOS_TOKEN } from './helpers.ts';

test('accepts well-formed tokens and lowercases APNs hex', () => {
  assert.deepEqual(parseRegistration({ token: IOS_TOKEN.toUpperCase(), platform: 'ios' }), { token: IOS_TOKEN, platform: 'ios' });
  assert.deepEqual(parseRegistration({ token: ANDROID_TOKEN, platform: 'android' }), { token: ANDROID_TOKEN, platform: 'android' });
});

test('rejects bad shapes, platforms, formats and extra fields', () => {
  for (const b of [
    null, [], 'x', {},
    { token: IOS_TOKEN },
    { token: IOS_TOKEN, platform: 'web' },
    { token: 'zz'.repeat(32), platform: 'ios' },
    { token: 'a'.repeat(63), platform: 'ios' },
    { token: ANDROID_TOKEN, platform: 'ios' },
    { token: 'short', platform: 'android' },
    { token: ANDROID_TOKEN + '/../x', platform: 'android' },
    { token: 'x'.repeat(5000), platform: 'android' },
    { token: IOS_TOKEN, platform: 'ios', name: 'Alex' },
    { token: 123, platform: 'ios' },
  ]) {
    assert.equal(parseRegistration(b), null, JSON.stringify(b)?.slice(0, 80));
  }
});

test('parseToken accepts either format', () => {
  assert.equal(parseToken({ token: IOS_TOKEN }), IOS_TOKEN);
  assert.equal(parseToken({ token: ANDROID_TOKEN, platform: 'android' }), ANDROID_TOKEN);
  assert.equal(parseToken({ token: 'nope' }), null);
  assert.equal(parseToken({ token: IOS_TOKEN, extra: 1 }), null);
});
