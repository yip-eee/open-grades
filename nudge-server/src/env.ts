import type { D1Database } from './d1.ts';

/** Bindings, vars (wrangler.toml) and secrets (`wrangler secret put`). */
export interface Env {
  DB: D1Database;
  NUDGE_INTERVAL_MINUTES?: string;
  STALE_DAYS?: string;
  MAX_DEVICES?: string;
  RATE_LIMIT_PER_MINUTE?: string;
  FCM_PRIORITY?: string;
  APNS_BUNDLE_ID?: string;
  APNS_PRODUCTION?: string;
  // Secrets
  APP_KEY?: string;
  FCM_SERVICE_ACCOUNT?: string;
  APNS_KEY?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
}

export interface Settings {
  intervalMinutes: number;
  staleDays: number;
  maxDevices: number;
  rateLimitPerMinute: number;
  fcmPriority: 'normal' | 'high';
  appKey: string | null;
}

function int(raw: string | undefined, def: number, min: number, max: number): number {
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= min && n <= max ? n : def;
}

export function settings(env: Env): Settings {
  const appKey = env.APP_KEY?.trim();
  return {
    // iOS throttles background pushes to a few an hour, so anything under 30 minutes is wasted.
    intervalMinutes: int(env.NUDGE_INTERVAL_MINUTES, 60, 30, 24 * 60),
    staleDays: int(env.STALE_DAYS, 30, 1, 365),
    maxDevices: int(env.MAX_DEVICES, 5000, 1, 1_000_000),
    rateLimitPerMinute: int(env.RATE_LIMIT_PER_MINUTE, 30, 1, 10_000),
    fcmPriority: env.FCM_PRIORITY === 'high' ? 'high' : 'normal',
    appKey: appKey && appKey.length >= 16 ? appKey : null,
  };
}
