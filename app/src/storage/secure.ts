// Credentials live only in the iOS Keychain / Android Keystore, never in plain storage or on a server.
import * as SecureStore from 'expo-secure-store';
import type { Credentials } from '@/core/types';

const KEY = 'portal-credentials-v1';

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
}
