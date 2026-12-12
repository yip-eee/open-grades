// Silent pushes to iOS over HTTP/2 (node:http2) with an ES256 provider JWT (node:crypto).
// Payload {"aps":{"content-available":1}}, apns-push-type: background, apns-priority: 5.
// iOS throttles background pushes (roughly 2-3 an hour), so hourly is the sensible floor.
import { connect, constants, type ClientHttp2Session } from 'node:http2';
import type { ApnsConfig } from './config.ts';
import { signJwt } from './jwt.ts';

export type SendResult = 'ok' | 'unregistered' | 'retry';

export interface Sender {
  send(token: string): Promise<SendResult>;
  close(): void;
}

const PAYLOAD = JSON.stringify({ aps: { 'content-available': 1 } });
// Apple: refresh no more than once every 20 minutes, and before 60 minutes.
const JWT_TTL_MS = 50 * 60_000;
const JWT_MIN_AGE_MS = 20 * 60_000;
const REQUEST_TIMEOUT_MS = 10_000;

// 400 reasons that mean "this token will never work for this app": drop it.
const DEAD_TOKEN_REASONS = new Set(['BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered']);

export interface ApnsOptions {
  /** Override for tests, e.g. http://localhost:1234. */
  origin?: string;
  now?: () => number;
  /** Seconds the push stays valid if the phone is offline. */
  expirySeconds?: number;
  log?: (msg: string) => void;
}

export class ApnsSender implements Sender {
  private session: ClientHttp2Session | null = null;
  private jwt: { value: string; issuedAt: number } | null = null;
  private readonly cfg: ApnsConfig;
  private readonly origin: string;
  private readonly now: () => number;
  private readonly expirySeconds: number;
  private readonly log: (msg: string) => void;

  constructor(cfg: ApnsConfig, opts: ApnsOptions = {}) {
    this.cfg = cfg;
    this.origin = opts.origin ?? (cfg.production ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com');
    this.now = opts.now ?? Date.now;
    this.expirySeconds = opts.expirySeconds ?? 3600;
    this.log = opts.log ?? ((m) => console.warn(m));
  }

  private token(forceRefresh = false): string {
    const t = this.now();
    const age = this.jwt ? t - this.jwt.issuedAt : Infinity;
    if (!this.jwt || age >= JWT_TTL_MS || (forceRefresh && age >= JWT_MIN_AGE_MS)) {
      this.jwt = {
        value: signJwt('ES256', { kid: this.cfg.keyId }, { iss: this.cfg.teamId, iat: Math.floor(t / 1000) }, this.cfg.privateKeyPem),
        issuedAt: t,
      };
    }
    return this.jwt.value;
  }

  private getSession(): ClientHttp2Session {
    if (this.session && !this.session.closed && !this.session.destroyed) return this.session;
    const s = connect(this.origin);
    s.on('error', () => { if (this.session === s) this.session = null; });
    s.on('goaway', () => { if (this.session === s) this.session = null; });
    s.on('close', () => { if (this.session === s) this.session = null; });
    s.unref();
    this.session = s;
    return s;
  }

  async send(deviceToken: string): Promise<SendResult> {
    let status: number;
    let reason: string | undefined;
    try {
      ({ status, reason } = await this.request(deviceToken));
    } catch {
      this.session?.destroy();
      this.session = null;
      return 'retry';
    }
    if (status === 200) return 'ok';
    if (status === 410) return 'unregistered';
    if (status === 400 && reason && DEAD_TOKEN_REASONS.has(reason)) return 'unregistered';
    if (status === 403 && (reason === 'ExpiredProviderToken' || reason === 'InvalidProviderToken')) {
      this.token(true);
      if (reason === 'InvalidProviderToken') this.log('apns: InvalidProviderToken, check APNS_KEY_ID, APNS_TEAM_ID and the .p8 key');
      return 'retry';
    }
    if (status === 400 || status === 403) this.log(`apns: ${status} ${reason ?? ''}`.trim());
    return 'retry';
  }

  private request(deviceToken: string): Promise<{ status: number; reason?: string }> {
    return new Promise((resolve, reject) => {
      const session = this.getSession();
      const req = session.request({
        [constants.HTTP2_HEADER_METHOD]: 'POST',
        [constants.HTTP2_HEADER_PATH]: `/3/device/${deviceToken}`,
        authorization: `bearer ${this.token()}`,
        'apns-topic': this.cfg.bundleId,
        'apns-push-type': 'background',
        'apns-priority': '5',
        'apns-expiration': String(Math.floor(this.now() / 1000) + this.expirySeconds),
        'content-type': 'application/json',
      });
      req.setTimeout(REQUEST_TIMEOUT_MS, () => {
        req.close(constants.NGHTTP2_CANCEL);
        reject(new Error('timeout'));
      });
      let status = 0;
      let body = '';
      req.setEncoding('utf8');
      req.on('response', (h) => { status = Number(h[constants.HTTP2_HEADER_STATUS]); });
      req.on('data', (c: string) => { if (body.length < 4096) body += c; });
      req.on('end', () => {
        let reason: string | undefined;
        try { reason = (JSON.parse(body) as { reason?: string }).reason; } catch { /* empty body on 200 */ }
        resolve({ status, reason });
      });
      req.on('error', reject);
      req.end(PAYLOAD);
    });
  }

  close(): void {
    this.session?.close();
    this.session = null;
  }
}
