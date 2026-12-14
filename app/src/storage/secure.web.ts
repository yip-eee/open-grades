// Web version: browsers have no keychain, so the password is kept in this tab's memory only and is
// gone when the page is closed or reloaded (the student signs in again; saved grades stay).
// Only who is signed in (portal + username, no password) is kept in localStorage, so a different
// student signing in on the same browser starts from a clean slate.
// (The phone build uses secure.ts, which keeps the sign-in in the iOS Keychain / Android Keystore.)
import type { Credentials } from '@/core/types';

const WHO_KEY = 'portal-sign-in-v1';

let saved: (Credentials & { portal: string }) | null = null;
let rejected = false;

function portalKey(baseUrl: string): string | null {
  try {
    const u = new URL(baseUrl);
    return `${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export async function saveCredentials(credentials: Credentials, portalBaseUrl: string): Promise<void> {
  const portal = portalKey(portalBaseUrl);
  if (!portal) throw new Error('Not a portal URL');
  saved = { ...credentials, portal };
  rejected = false;
  storage()?.setItem(WHO_KEY, JSON.stringify({ portal, username: credentials.username }));
}

export async function savedSignIn(): Promise<{ portal: string | null; username: string } | null> {
  const raw = storage()?.getItem(WHO_KEY);
  if (!raw) return null;
  try {
    const { portal, username } = JSON.parse(raw) as { portal?: string; username?: string };
    return { portal: portal ?? null, username: (username ?? '').trim().toLowerCase() };
  } catch {
    return null;
  }
}

export function isDifferentSignIn(
  savedNow: { portal: string | null; username: string } | null,
  next: { portalBaseUrl: string; username: string },
): boolean {
  if (!savedNow) return false;
  const portal = portalKey(next.portalBaseUrl);
  if (savedNow.portal && portal && savedNow.portal !== portal) return true;
  const user = next.username.trim().toLowerCase();
  return !!savedNow.username && !!user && savedNow.username !== user;
}

export async function markCredentialsRejected(): Promise<void> {
  rejected = true;
}

export async function credentialsRejected(): Promise<boolean> {
  return rejected;
}

export async function loadCredentials(portalBaseUrl?: string): Promise<Credentials | null> {
  if (!saved) return null;
  if (portalBaseUrl !== undefined && saved.portal !== portalKey(portalBaseUrl)) return null;
  const { portal: _portal, ...c } = saved;
  return c;
}

export async function clearCredentials(): Promise<void> {
  saved = null;
  rejected = false;
  storage()?.removeItem(WHO_KEY);
}
