// Credentials live only in the iOS Keychain / Android Keystore, never in plain storage or on a server.
import * as SecureStore from 'expo-secure-store';
import type { Credentials } from '@/core/types';

const KEY = 'portal-credentials-v1';
// Set when the portal said the saved password is wrong (or the account is locked). While it is set
// the app never tries that password again by itself: repeated wrong passwords can lock the account.
const REJECTED_KEY = 'portal-credentials-rejected-v1';

// AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: background refresh can read it while the phone is locked,
// and it is not copied into backups or onto a new phone.
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/** The portal a sign-in belongs to, e.g. "school.aeries.net/student". */
function portalKey(baseUrl: string): string | null {
  try {
    const u = new URL(baseUrl);
    return `${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

/** Saves the sign-in together with the portal it was typed into, so it is never sent to another one. */
export async function saveCredentials(credentials: Credentials, portalBaseUrl: string): Promise<void> {
  const portal = portalKey(portalBaseUrl);
  if (!portal) throw new Error('Not a portal URL');
  await SecureStore.setItemAsync(KEY, JSON.stringify({ ...credentials, portal }), OPTIONS);
  await SecureStore.deleteItemAsync(REJECTED_KEY, OPTIONS);
}

/** Who is signed in on this phone (portal + username, lowercased), or null. No password. */
export async function savedSignIn(): Promise<{ portal: string | null; username: string } | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (!raw) return null;
  try {
    const { portal, username } = JSON.parse(raw) as { portal?: string; username?: string };
    return { portal: portal ?? null, username: (username ?? '').trim().toLowerCase() };
  } catch {
    return null;
  }
}

/** True when `next` is a different student (or portal) than the sign-in saved now. */
export function isDifferentSignIn(
  saved: { portal: string | null; username: string } | null,
  next: { portalBaseUrl: string; username: string },
): boolean {
  if (!saved) return false;
  const portal = portalKey(next.portalBaseUrl);
  if (saved.portal && portal && saved.portal !== portal) return true;
  const user = next.username.trim().toLowerCase();
  return !!saved.username && !!user && saved.username !== user;
}

/** Remembers that the portal turned down the saved password. Cleared by the next saveCredentials. */
export async function markCredentialsRejected(): Promise<void> {
  await SecureStore.setItemAsync(REJECTED_KEY, '1', OPTIONS);
}

export async function credentialsRejected(): Promise<boolean> {
  return (await SecureStore.getItemAsync(REJECTED_KEY, OPTIONS)) === '1';
}

/**
 * The saved sign-in. Pass the portal you are about to send it to: a sign-in saved for a different
 * portal (the student changed school, or picked a pasted link) is not returned.
 */
export async function loadCredentials(portalBaseUrl?: string): Promise<Credentials | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (!raw) return null;
  try {
    const { portal, ...c } = JSON.parse(raw) as Credentials & { portal?: string };
    if (portalBaseUrl !== undefined && portal !== undefined && portal !== portalKey(portalBaseUrl)) return null;
    if (c.kind === 'password' && c.username && c.password) return { kind: 'password', username: c.username, password: c.password };
    if (c.kind === 'sso' && c.username) return { kind: 'sso', username: c.username };
  } catch {
    // fall through: unreadable entry
  }
  await clearCredentials();
  return null;
}

export async function clearCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY, OPTIONS);
  await SecureStore.deleteItemAsync(REJECTED_KEY, OPTIONS);
}
