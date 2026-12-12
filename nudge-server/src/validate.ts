import type { Platform } from './store.ts';

// APNs device tokens are hex (64 chars today; Apple says not to hard-code the length).
const APNS_TOKEN = /^[0-9a-f]{64,200}$/;
// FCM registration tokens are URL-safe base64 plus ':' (about 150-180 chars today).
const FCM_TOKEN = /^[A-Za-z0-9_:\-]{100,4096}$/;

export interface Registration {
  token: string;
  platform: Platform;
}

/** Returns a normalised registration, or null if the input is not exactly what we expect. */
export function parseRegistration(body: unknown): Registration | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.some((k) => k !== 'token' && k !== 'platform')) return null;
  const { token, platform } = body as Record<string, unknown>;
  if (typeof token !== 'string' || typeof platform !== 'string') return null;
  if (platform === 'ios') {
    const t = token.toLowerCase();
    return APNS_TOKEN.test(t) ? { token: t, platform } : null;
  }
  if (platform === 'android') {
    return FCM_TOKEN.test(token) ? { token, platform } : null;
  }
  return null;
}

/** For unregister: token only, any platform's format. */
export function parseToken(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.some((k) => k !== 'token' && k !== 'platform')) return null;
  const { token } = body as Record<string, unknown>;
  if (typeof token !== 'string') return null;
  if (APNS_TOKEN.test(token.toLowerCase())) return token.toLowerCase();
  if (FCM_TOKEN.test(token)) return token;
  return null;
}
