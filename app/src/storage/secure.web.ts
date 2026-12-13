// Web preview only: browsers have no keychain, so passwords are never saved there.
// (The phone build uses secure.ts, which keeps them in the iOS Keychain / Android Keystore.)
import type { Credentials } from '@/core/types';

export async function saveCredentials(_credentials: Credentials, _portalBaseUrl: string): Promise<void> {}

export async function loadCredentials(_portalBaseUrl?: string): Promise<Credentials | null> {
  return null;
}

export async function clearCredentials(): Promise<void> {}
