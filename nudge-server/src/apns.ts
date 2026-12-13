// Silent pushes to iOS through APNs with an ES256 provider JWT.
// Payload {"aps":{"content-available":1}}, apns-push-type: background, apns-priority: 5.
import { signJwt } from './jwt.ts';

export type SendResult = 'ok' | 'unregistered' | 'retry';

export interface Sender {
  send(token: string): Promise<SendResult>;
}

export interface ApnsConfig {
  keyId: string;
  teamId: string;
  privateKeyPem: string;
  bundleId: string;
  production: boolean;
}

const PAYLOAD = JSON.stringify({ aps: { 'content-available': 1 } });
const TIMEOUT_MS = 10_000;
// 400 reasons that mean "this token will never work for this app": drop it.
const DEAD_TOKEN_REASONS = new Set(['BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered']);

/** Apple wants the provider JWT reused for 20-60 minutes, so callers cache it (see scheduler). */
export function makeApnsJwt(cfg: ApnsConfig, nowMs: number): Promise<string> {
  return signJwt('ES256', { kid: cfg.keyId }, { iss: cfg.teamId, iat: Math.floor(nowMs / 1000) }, cfg.privateKeyPem);
}

export interface ApnsOptions {
  fetch?: typeof fetch;
  expirySeconds?: number;
  nowMs?: number;
  log?: (msg: string) => void;
}

export function apnsSender(cfg: ApnsConfig, jwt: string, opts: ApnsOptions = {}): Sender & { jwtRejected: boolean } {
  const doFetch = opts.fetch ?? fetch;
  const host = cfg.production ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com';
  const expires = String(Math.floor((opts.nowMs ?? Date.now()) / 1000) + (opts.expirySeconds ?? 3600));
  const log = opts.log ?? ((m: string) => console.warn(m));
  const sender = {
    jwtRejected: false,
    async send(token: string): Promise<SendResult> {
      let res: Response;
      try {
        res = await doFetch(`${host}/3/device/${token}`, {
          method: 'POST',
          headers: {
            authorization: `bearer ${jwt}`,
            'apns-topic': cfg.bundleId,
            'apns-push-type': 'background',
            'apns-priority': '5',
            'apns-expiration': expires,
            'content-type': 'application/json',
          },
          body: PAYLOAD,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        return 'retry';
      }
      if (res.status === 200) return 'ok';
      if (res.status === 410) return 'unregistered';
      let reason: string | undefined;
      try { reason = ((await res.json()) as { reason?: string }).reason; } catch { /* no body */ }
      if (res.status === 400 && reason && DEAD_TOKEN_REASONS.has(reason)) return 'unregistered';
      if (res.status === 403 && (reason === 'ExpiredProviderToken' || reason === 'InvalidProviderToken')) {
        sender.jwtRejected = true;
        if (reason === 'InvalidProviderToken') log('apns: InvalidProviderToken, check APNS_KEY_ID, APNS_TEAM_ID and APNS_KEY');
        return 'retry';
      }
      if (res.status === 400 || res.status === 403) log(`apns: ${res.status} ${reason ?? ''}`.trim());
      return 'retry';
    },
  };
  return sender;
}
