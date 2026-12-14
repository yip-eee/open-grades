// Web version of sync-token.ts. The sync token stays in localStorage so to-dos keep syncing after a
// reload (the portal password does not: see secure.web.ts). It only unlocks this student's to-dos.
import type { SyncToken } from './sync-token';

export type { SyncToken } from './sync-token';

const KEY = 'todo-sync-token-v1';

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export async function loadSyncToken(): Promise<SyncToken | null> {
  const raw = storage()?.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SyncToken;
  } catch {
    return null;
  }
}

export async function saveSyncToken(t: SyncToken): Promise<void> {
  storage()?.setItem(KEY, JSON.stringify(t));
}

export async function clearSyncToken(): Promise<void> {
  storage()?.removeItem(KEY);
}
