// Credentials and session cookies live only in the iOS Keychain / Android Keystore.
import * as SecureStore from 'expo-secure-store';
import type { Credentials } from '@/core/types';

const KEY = 'portal-credentials';

export async function saveCredentials(_credentials: Credentials): Promise<void> {
  // TODO: SecureStore.setItemAsync(KEY, JSON.stringify(credentials), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK })
  // AFTER_FIRST_UNLOCK lets background refresh read it while the phone is locked.
  void SecureStore;
  void KEY;
  throw new Error('TODO: saveCredentials');
}

export async function loadCredentials(): Promise<Credentials | null> {
  throw new Error('TODO: loadCredentials');
}

export async function clearCredentials(): Promise<void> {
  throw new Error('TODO: clearCredentials');
}
