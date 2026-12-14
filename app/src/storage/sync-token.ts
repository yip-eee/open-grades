// The to-do sync token (from our /api/sync/link), kept in the iOS Keychain / Android Keystore.
// It only unlocks this student's synced to-do list; it is not the portal password or cookie.
import * as SecureStore from 'expo-secure-store';

const KEY = 'todo-sync-token-v1';
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export interface SyncToken {
  token: string;
  expiresAt: string;
  account: string;
  /** Portal host the token was issued for, e.g. "school.aeries.net". */
  host: string;
}

export async function loadSyncToken(): Promise<SyncToken | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SyncToken;
  } catch {
    return null;
  }
}

export async function saveSyncToken(t: SyncToken): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(t), OPTIONS);
}

export async function clearSyncToken(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY, OPTIONS);
}
