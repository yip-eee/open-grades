// One refresh cycle: sign in if needed -> fetch -> save -> diff -> notify.
// Called from app foreground, pull-to-refresh, the background task and nudge pushes.

export type RefreshReason = 'foreground' | 'pull' | 'background' | 'nudge';

export interface RefreshResult {
  ok: boolean;
  changes: number;
  error?: 'login' | 'parse' | 'network';
}

export async function refresh(_reason: RefreshReason): Promise<RefreshResult> {
  // TODO:
  // 1. loadCredentials(); if none, return
  // 2. build the adapter for the saved district; login if the session expired
  // 3. fetch terms, classes, assignments
  // 4. diffSnapshots(await loadSnapshot(), next); saveSnapshot(next)
  // 5. notifyChanges(changes) unless reason is 'pull' or 'foreground'
  // 6. update widgets / Live Activity data
  // Skip if the last refresh was under ~5 minutes ago, to be gentle on district servers.
  throw new Error('TODO: refresh');
}
