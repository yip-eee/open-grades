// Data-only messages to Android via the FCM HTTP v1 API.
// OAuth access token from the service account (JWT bearer grant, RS256), cached until near expiry.
import type { FcmServiceAccount } from './config.ts';
import type { SendResult, Sender } from './apns.ts';
import { signJwt } from './jwt.ts';

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const REQUEST_TIMEOUT_MS = 10_000;

export interface FcmOptions {
  fetch?: typeof fetch;
  now?: () => number;
  priority?: 'normal' | 'high';
  ttlSeconds?: number;
  log?: (msg: string) => void;
}

interface FcmError {
  error?: { status?: string; details?: { '@type'?: string; errorCode?: string }[] };
}

export class FcmSender implements Sender {
  private access: { value: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;
  private readonly sa: FcmServiceAccount;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private readonly priority: 'normal' | 'high';
  private readonly ttlSeconds: number;
  private readonly log: (msg: string) => void;

  constructor(sa: FcmServiceAccount, opts: FcmOptions = {}) {
    this.sa = sa;
    this.fetch = opts.fetch ?? globalThis.fetch;
    this.now = opts.now ?? Date.now;
    this.priority = opts.priority ?? 'normal';
    this.ttlSeconds = opts.ttlSeconds ?? 3600;
    this.log = opts.log ?? ((m) => console.warn(m));
  }

  private tokenUri(): string {
    // Only ever send the signed assertion to Google's token endpoint.
    const uri = this.sa.token_uri ?? DEFAULT_TOKEN_URI;
    return new URL(uri).hostname === 'oauth2.googleapis.com' ? uri : DEFAULT_TOKEN_URI;
  }

  private async accessToken(): Promise<string> {
    if (this.access && this.now() < this.access.expiresAt) return this.access.value;
    this.pending ??= this.fetchAccessToken().finally(() => { this.pending = null; });
    return this.pending;
  }

  private async fetchAccessToken(): Promise<string> {
    const iat = Math.floor(this.now() / 1000);
    const assertion = signJwt('RS256', {}, {
      iss: this.sa.client_email,
      scope: SCOPE,
      aud: this.tokenUri(),
      iat,
      exp: iat + 3600,
    }, this.sa.private_key);
    const res = await this.fetch(this.tokenUri(), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`fcm oauth ${res.status}`);
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new Error('fcm oauth: no access_token');
    // Refresh 5 minutes early.
    this.access = { value: json.access_token, expiresAt: this.now() + ((json.expires_in ?? 3600) - 300) * 1000 };
    return json.access_token;
  }

  async send(deviceToken: string): Promise<SendResult> {
    let res: Response;
    try {
      const bearer = await this.accessToken();
      res = await this.fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(this.sa.project_id)}/messages:send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            data: { nudge: '1' },
            android: { priority: this.priority, ttl: `${this.ttlSeconds}s` },
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return 'retry';
    }
    if (res.ok) return 'ok';

    let err: FcmError = {};
    try { err = (await res.json()) as FcmError; } catch { /* non-JSON error */ }
    const code = err.error?.details?.find((d) => d.errorCode)?.errorCode ?? err.error?.status;

    if (code === 'UNREGISTERED' || code === 'SENDER_ID_MISMATCH' || res.status === 404) return 'unregistered';
    // Our payload is fixed, so INVALID_ARGUMENT means the token itself is malformed.
    if (code === 'INVALID_ARGUMENT') return 'unregistered';
    if (res.status === 401) this.access = null;
    if (res.status === 401 || res.status === 403) this.log(`fcm: ${res.status} ${code ?? ''}`.trim());
    return 'retry';
  }

  close(): void {}
}
