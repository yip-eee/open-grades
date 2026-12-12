// Registers this device with the optional nudge server so it gets silent wake-up pushes.
// Sends only the raw APNs/FCM token and platform: no name, district, grades or credentials.
// Both functions resolve quietly when the server can't be reached; the app works without it.
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const MARKER_KEY = 'nudge-registration';
const REREGISTER_AFTER_MS = 24 * 60 * 60 * 1000; // server prunes devices not seen for 30 days
const TIMEOUT_MS = 10_000;
// Optional speed bump against drive-by registrations; must match APP_KEY on the server.
const APP_KEY = process.env.EXPO_PUBLIC_NUDGE_APP_KEY;

interface Marker {
  url: string;
  token: string;
  at: number;
}

let tokenSubscription: { remove(): void } | null = null;

/** https only (http allowed in dev builds for a local server). No credentials, query or hash. */
function normaliseUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    const okScheme = u.protocol === 'https:' || (__DEV__ && u.protocol === 'http:');
    if (!okScheme || u.username || u.password || u.search || u.hash) return null;
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

async function readMarker(): Promise<Marker | null> {
  try {
    const raw = await SecureStore.getItemAsync(MARKER_KEY);
    return raw ? (JSON.parse(raw) as Marker) : null;
  } catch {
    return null;
  }
}

async function call(base: string, method: 'POST' | 'DELETE', body: object): Promise<boolean> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (APP_KEY) headers['x-app-key'] = APP_KEY;
  const res = await fetch(`${base}/v1/devices`, {
    method,
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return res.ok;
}

async function registerToken(base: string, platform: 'ios' | 'android', token: string, force = false): Promise<void> {
  const marker = await readMarker();
  const fresh = marker && marker.url === base && marker.token === token && Date.now() - marker.at < REREGISTER_AFTER_MS;
  if (fresh && !force) return;
  if (!(await call(base, 'POST', { token, platform }))) return;
  // Token rotated or server changed: tell the old server to forget the old token.
  if (marker && (marker.token !== token || marker.url !== base)) {
    await call(marker.url, 'DELETE', { token: marker.token }).catch(() => false);
  }
  await SecureStore.setItemAsync(MARKER_KEY, JSON.stringify({ url: base, token, at: Date.now() } satisfies Marker));
}

function nativeToken(t: Notifications.DevicePushToken): { platform: 'ios' | 'android'; token: string } | null {
  if ((t.type === 'ios' || t.type === 'android') && typeof t.data === 'string') return { platform: t.type, token: t.data };
  return null;
}

/** Call after sign-in when settings.nudgeServer.enabled is on. Safe to call on every launch. */
export async function registerWithNudgeServer(serverUrl: string): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const base = normaliseUrl(serverUrl);
  if (!base) return;
  try {
    const t = nativeToken(await Notifications.getDevicePushTokenAsync());
    if (t) await registerToken(base, t.platform, t.token);
  } catch {
    // Offline or server down: try again next launch.
  }
  tokenSubscription?.remove();
  tokenSubscription = Notifications.addPushTokenListener((next) => {
    const t = nativeToken(next);
    if (t) registerToken(base, t.platform, t.token, true).catch(() => {});
  });
}

/** Call on sign-out or when the user turns the nudge server off. */
export async function unregisterFromNudgeServer(serverUrl: string): Promise<void> {
  tokenSubscription?.remove();
  tokenSubscription = null;
  const marker = await readMarker();
  const base = normaliseUrl(serverUrl) ?? marker?.url ?? null;
  try {
    let token = marker?.token;
    if (!token && (Platform.OS === 'ios' || Platform.OS === 'android')) {
      token = nativeToken(await Notifications.getDevicePushTokenAsync())?.token;
    }
    if (base && token) await call(base, 'DELETE', { token });
    if (marker && marker.url !== base) await call(marker.url, 'DELETE', { token: marker.token });
  } catch {
    // Server unreachable: it prunes devices that stop re-registering after 30 days.
  } finally {
    await SecureStore.deleteItemAsync(MARKER_KEY).catch(() => {});
  }
}
