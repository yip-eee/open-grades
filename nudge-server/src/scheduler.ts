// One cron pass: nudge the devices that are due, then record the results in one D1 batch.
// Free-plan budget: 50 subrequests (fetches + D1 queries) per run, 6 connections at once.
import { apnsSender, makeApnsJwt, type ApnsConfig, type SendResult, type Sender } from './apns.ts';
import { settings, type Env } from './env.ts';
import { fcmSender, fetchFcmAccessToken, parseServiceAccount } from './fcm.ts';
import { Store, type Device, type Outcome, type Platform } from './store.ts';

const MIN = 60_000;
/** Pushes per run. 40 + up to 6 D1 queries + 1 OAuth fetch stays under the 50-subrequest limit. */
export const BATCH = 40;
const CONCURRENCY = 6;
const APNS_JWT_TTL = 50 * MIN; // Apple: reuse 20-60 minutes

export interface RunStats { ok: number; unregistered: number; retry: number; skipped: number; pruned: number }

export interface RunDeps {
  now?: number;
  fetch?: typeof fetch;
  random?: () => number;
  log?: (msg: string) => void;
}

function apnsConfig(env: Env): ApnsConfig | null {
  if (!env.APNS_KEY || !env.APNS_KEY_ID || !env.APNS_TEAM_ID || !env.APNS_BUNDLE_ID) return null;
  return {
    keyId: env.APNS_KEY_ID.trim(),
    teamId: env.APNS_TEAM_ID.trim(),
    privateKeyPem: env.APNS_KEY,
    bundleId: env.APNS_BUNDLE_ID.trim(),
    production: env.APNS_PRODUCTION === 'true',
  };
}

export async function runOnce(env: Env, deps: RunDeps = {}): Promise<RunStats> {
  const now = deps.now ?? Date.now();
  const random = deps.random ?? Math.random;
  const log = deps.log ?? ((m: string) => console.log(m));
  const s = settings(env);
  const interval = s.intervalMinutes * MIN;
  const store = new Store(env.DB);
  const stats: RunStats = { ok: 0, unregistered: 0, retry: 0, skipped: 0, pruned: 0 };

  const devices = await store.due(now, BATCH);
  const has = (p: Platform) => devices.some((d) => d.platform === p);

  // Build senders only for platforms that have work, reusing cached credentials.
  const senders: Partial<Record<Platform, Sender & { jwtRejected?: boolean; tokenRejected?: boolean }>> = {};
  const apns = apnsConfig(env);
  const sa = parseServiceAccount(env.FCM_SERVICE_ACCOUNT);
  const cached = has('ios') || has('android') ? await store.cacheGet(['apns_jwt', 'fcm_token'], now) : {};
  try {
    if (apns && has('ios')) {
      let jwt = cached.apns_jwt;
      if (!jwt) {
        jwt = await makeApnsJwt(apns, now);
        await store.cacheSet('apns_jwt', jwt, now + APNS_JWT_TTL);
      }
      senders.ios = apnsSender(apns, jwt, { fetch: deps.fetch, nowMs: now, expirySeconds: s.intervalMinutes * 60, log });
    }
  } catch (e) {
    log(`apns setup failed: ${e instanceof Error ? e.message : 'unknown'}`);
  }
  try {
    if (sa && has('android')) {
      let token = cached.fcm_token;
      if (!token) {
        const t = await fetchFcmAccessToken(sa, now, deps.fetch);
        token = t.token;
        await store.cacheSet('fcm_token', token, t.expiresAt);
      }
      senders.android = fcmSender(sa.project_id, token, { fetch: deps.fetch, priority: s.fcmPriority, ttlSeconds: s.intervalMinutes * 60, log });
    }
  } catch (e) {
    log(`fcm setup failed: ${e instanceof Error ? e.message : 'unknown'}`);
  }

  const outcomes: Outcome[] = [];
  let next = 0;
  const worker = async () => {
    while (next < devices.length) {
      const d: Device = devices[next++]!;
      const sender = senders[d.platform];
      if (!sender) {
        // Platform not configured (or credentials failed): look again next interval.
        outcomes.push({ token: d.token, kind: 'retry', nextDueAt: now + interval });
        stats.skipped++;
        continue;
      }
      let result: SendResult;
      try {
        result = await sender.send(d.token);
      } catch {
        result = 'retry';
      }
      stats[result]++;
      if (result === 'ok') {
        // +/- 10% jitter so devices registered together don't stay in lockstep.
        outcomes.push({ token: d.token, kind: 'ok', nextDueAt: now + Math.round(interval * (0.9 + 0.2 * random())) });
      } else if (result === 'unregistered') {
        outcomes.push({ token: d.token, kind: 'unregistered' });
      } else {
        // Back off 2, 4, 8 ... minutes, capped at the interval.
        outcomes.push({ token: d.token, kind: 'retry', nextDueAt: now + Math.min(interval, 2 * MIN * 2 ** Math.min(d.failures, 10)) });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, devices.length) }, worker));

  // Credentials the push service rejected: drop the cached copy so the next run makes a fresh one.
  if (senders.ios?.jwtRejected) await store.cacheSet('apns_jwt', '', 0);
  if (senders.android?.tokenRejected) await store.cacheSet('fcm_token', '', 0);

  stats.pruned = await store.record(outcomes, now, now - s.staleDays * 24 * 60 * MIN);
  return stats;
}
