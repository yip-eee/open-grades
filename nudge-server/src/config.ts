// Reads all settings from environment variables. Secrets (APNs .p8 key, FCM service account)
// are read from files whose paths are given here, or inline from *_B64 env vars for hosts
// that only support env vars. Nothing secret is ever logged.
import { readFileSync } from 'node:fs';

export interface ApnsConfig {
  keyId: string;
  teamId: string;
  privateKeyPem: string;
  bundleId: string;
  production: boolean;
}

export interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface Config {
  port: number;
  host: string;
  dbPath: string;
  intervalMinutes: number;
  staleDays: number;
  maxDevices: number;
  trustProxy: boolean;
  appKey: string | null;
  rateLimitPerMinute: number;
  fcmPriority: 'normal' | 'high';
  apns: ApnsConfig | null;
  fcm: FcmServiceAccount | null;
}

type Env = Record<string, string | undefined>;

function int(env: Env, name: string, def: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return n;
}

function bool(env: Env, name: string, def: boolean): boolean {
  const raw = env[name]?.trim().toLowerCase();
  if (!raw) return def;
  if (['1', 'true', 'yes'].includes(raw)) return true;
  if (['0', 'false', 'no'].includes(raw)) return false;
  throw new Error(`${name} must be true or false`);
}

/** Reads a secret from NAME_B64 (base64) if set, else from the file at NAME_PATH. */
function secret(env: Env, name: string, read: (p: string) => string): string | null {
  const b64 = env[`${name}_B64`];
  if (b64) return Buffer.from(b64, 'base64').toString('utf8');
  const path = env[`${name}_PATH`];
  if (!path) return null;
  try {
    return read(path);
  } catch {
    return null;
  }
}

export function loadConfig(env: Env = process.env, read = (p: string) => readFileSync(p, 'utf8')): Config {
  const appKey = env.APP_KEY?.trim() || null;
  if (appKey !== null && appKey.length < 16) throw new Error('APP_KEY must be at least 16 characters');

  let apns: ApnsConfig | null = null;
  const apnsKey = secret(env, 'APNS_KEY', read);
  if (env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_BUNDLE_ID && apnsKey) {
    if (!/^[A-Z0-9]{10}$/.test(env.APNS_KEY_ID)) throw new Error('APNS_KEY_ID must be the 10-character key id');
    if (!/^[A-Z0-9]{10}$/.test(env.APNS_TEAM_ID)) throw new Error('APNS_TEAM_ID must be the 10-character team id');
    apns = {
      keyId: env.APNS_KEY_ID,
      teamId: env.APNS_TEAM_ID,
      privateKeyPem: apnsKey,
      bundleId: env.APNS_BUNDLE_ID,
      production: bool(env, 'APNS_PRODUCTION', false),
    };
  }

  let fcm: FcmServiceAccount | null = null;
  const sa = secret(env, 'FCM_SERVICE_ACCOUNT', read);
  if (sa) {
    let parsed: Partial<FcmServiceAccount>;
    try {
      parsed = JSON.parse(sa) as Partial<FcmServiceAccount>;
    } catch {
      throw new Error('FCM service account is not valid JSON');
    }
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      throw new Error('FCM service account needs project_id, client_email and private_key');
    }
    fcm = {
      project_id: parsed.project_id,
      client_email: parsed.client_email,
      private_key: parsed.private_key,
      token_uri: parsed.token_uri,
    };
  }

  const fcmPriority = (env.FCM_PRIORITY ?? 'normal').toLowerCase();
  if (fcmPriority !== 'normal' && fcmPriority !== 'high') throw new Error('FCM_PRIORITY must be normal or high');

  return {
    port: int(env, 'PORT', 8080, 1, 65535),
    host: env.HOST || '0.0.0.0',
    dbPath: env.DB_PATH || './nudge.db',
    // iOS throttles background pushes to a few an hour, so anything under 30 minutes is wasted.
    intervalMinutes: int(env, 'NUDGE_INTERVAL_MINUTES', 60, 30, 24 * 60),
    staleDays: int(env, 'STALE_DAYS', 30, 1, 365),
    maxDevices: int(env, 'MAX_DEVICES', 100_000, 1, 10_000_000),
    trustProxy: bool(env, 'TRUST_PROXY', false),
    appKey,
    rateLimitPerMinute: int(env, 'RATE_LIMIT_PER_MINUTE', 30, 1, 10_000),
    fcmPriority,
    apns,
    fcm,
  };
}
