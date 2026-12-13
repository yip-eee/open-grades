// Data-only messages to Android via the FCM HTTP v1 API, authorised with a service-account OAuth token.
import type { SendResult, Sender } from './apns.ts';
import { signJwt } from './jwt.ts';

export interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
// Always Google's endpoint, whatever token_uri the JSON says, so the signed assertion can't be redirected.
const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 10_000;

export function parseServiceAccount(raw: string | undefined): FcmServiceAccount | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<FcmServiceAccount>;
    if (typeof j.project_id === 'string' && typeof j.client_email === 'string' && typeof j.private_key === 'string') {
      return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key };
    }
  } catch { /* fall through */ }
  return null;
}

/** Returns an access token and its expiry (ms). Callers cache it (see scheduler). */
export async function fetchFcmAccessToken(sa: FcmServiceAccount, nowMs: number, doFetch: typeof fetch = fetch): Promise<{ token: string; expiresAt: number }> {
  const iat = Math.floor(nowMs / 1000);
  const assertion = await signJwt('RS256', {}, { iss: sa.client_email, scope: SCOPE, aud: TOKEN_URI, iat, exp: iat + 3600 }, sa.private_key);
  const res = await doFetch(TOKEN_URI, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`fcm oauth ${res.status}`);
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error('fcm oauth: no access_token');
  // Refresh 5 minutes early.
  return { token: json.access_token, expiresAt: nowMs + ((json.expires_in ?? 3600) - 300) * 1000 };
}

interface FcmError {
  error?: { status?: string; details?: { errorCode?: string }[] };
}

export interface FcmOptions {
  fetch?: typeof fetch;
  priority?: 'normal' | 'high';
  ttlSeconds?: number;
  log?: (msg: string) => void;
}

export function fcmSender(projectId: string, accessToken: string, opts: FcmOptions = {}): Sender & { tokenRejected: boolean } {
  const doFetch = opts.fetch ?? fetch;
  const log = opts.log ?? ((m: string) => console.warn(m));
  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`;
  const sender = {
    tokenRejected: false,
    async send(token: string): Promise<SendResult> {
      let res: Response;
      try {
        res = await doFetch(url, {
          method: 'POST',
          headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            message: {
              token,
              data: { nudge: '1' },
              android: { priority: opts.priority ?? 'normal', ttl: `${opts.ttlSeconds ?? 3600}s` },
            },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        return 'retry';
      }
      if (res.ok) return 'ok';
      let err: FcmError = {};
      try { err = (await res.json()) as FcmError; } catch { /* non-JSON */ }
      const code = err.error?.details?.find((d) => d.errorCode)?.errorCode ?? err.error?.status;
      // Only FCM's own verdict on the token counts. A bare 404 (say, a mistyped project_id in the
      // service account) must not delete every Android device in one pass.
      if (code === 'UNREGISTERED' || code === 'SENDER_ID_MISMATCH') return 'unregistered';
      // Our payload is fixed, so INVALID_ARGUMENT means the token itself is malformed.
      if (code === 'INVALID_ARGUMENT') return 'unregistered';
      if (res.status === 401) sender.tokenRejected = true;
      if (res.status === 401 || res.status === 403) log(`fcm: ${res.status} ${code ?? ''}`.trim());
      return 'retry';
    },
  };
  return sender;
}
