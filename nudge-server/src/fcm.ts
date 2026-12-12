// Data-only messages to Android via the FCM HTTP v1 API.
// Body: { message: { token, data: { nudge: '1' }, android: { priority: 'high' } } }
// Get the OAuth token from the service account (JWT grant, node:crypto) and cache it.

import type { SendResult } from './apns.ts';

export async function sendFcmNudge(_token: string): Promise<SendResult> {
  // TODO: map UNREGISTERED / INVALID_ARGUMENT -> 'unregistered'.
  throw new Error('TODO: sendFcmNudge');
}
