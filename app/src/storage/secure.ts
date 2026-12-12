// Credentials live only in the iOS Keychain / Android Keystore, never in plain storage or on a server.
import * as SecureStore from 'expo-secure-store';
import type { Credentials } from '@/core/types';

const KEY = 'portal-credentials-v1';

// AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: background refresh can read it while the phone is locked,
// and it is not copied into backups or onto a new phone.
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export async function saveCredentials(credentials: Credentials): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(credentials), OPTIONS);
}

export async function loadCredentials(): Promise<Credentials | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Credentials;
    if (c.kind === 'password' && c.username && c.password) return c;
    if (c.kind === 'sso' && c.username) return c;
  } catch {
    // fall through: unreadable entry
  }
  await clearCredentials();
  return null;
}

export async function clearCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY, OPTIONS);
}
