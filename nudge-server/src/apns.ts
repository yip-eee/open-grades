// Silent pushes to iOS over HTTP/2 (node:http2) with an ES256 JWT (node:crypto).
// Payload: {"aps":{"content-available":1}}, headers apns-push-type: background, apns-priority: 5.
// iOS throttles background pushes (roughly 2-3 an hour), so hourly is the sensible floor.

export type SendResult = 'ok' | 'unregistered' | 'retry';

export async function sendApnsNudge(_token: string): Promise<SendResult> {
  // TODO: reuse one HTTP/2 session; refresh the JWT every ~50 minutes; map 410 -> 'unregistered'.
  throw new Error('TODO: sendApnsNudge');
}
