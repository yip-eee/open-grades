// Keeps the to-do list the same on every device a student signs in on.
//
// The list itself stays offline-first in storage/todos.ts. This file:
// 1. links the device to the student's synced list: right after a successful portal refresh (when
//    the portal session is fresh) it sends the portal's session cookies, never the password, to our
//    /api/sync/link, which reads the student's ID off the portal and returns a sync token;
// 2. syncs: sends edited items and pulls what other devices changed (POST /api/sync/todos).
// The server side is src/server/. With sync turned off in Settings nothing is sent.
import { Platform } from 'react-native';
import { create } from 'zustand';
import { LIMITS, pendingChanges, type SyncResponse } from '@/core/todo-sync';
import { loadDistrict } from '@/storage/district';
import { useSettings } from '@/storage/settings';
import { clearSyncToken, loadSyncToken, saveSyncToken, type SyncToken } from '@/storage/sync-token';
import { useTodos } from '@/storage/todos';
import { portalCookieJars } from './portal-http';

/** Where the sync API lives: this site on web, the public Vercel deployment in the phone app. */
export const SYNC_SERVER_URL = Platform.OS === 'web' ? '' : 'https://open-grades.vercel.app';

const RELINK_BEFORE_MS = 14 * 24 * 3600 * 1000; // renew the token in its last two weeks
const DEBOUNCE_MS = 1500;
const TIMEOUT_MS = 20_000;

export type TodoSyncStatus = 'off' | 'not-linked' | 'syncing' | 'synced' | 'offline' | 'error';

export const useTodoSync = create<{ status: TodoSyncStatus; lastSyncedAt?: string }>(() => ({ status: 'not-linked' }));

const setStatus = (status: TodoSyncStatus) =>
  useTodoSync.setState(status === 'synced' ? { status, lastSyncedAt: new Date().toISOString() } : { status });

const enabled = () => useSettings.getState().todoSync !== false;

async function post(path: string, body: unknown, token?: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${SYNC_SERVER_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      // Phones: never send the portal's cookies along by accident (they share one cookie store).
      // Web: same-origin, so the site's own cookies (e.g. Vercel's preview sign-in) still go with it.
      credentials: Platform.OS === 'web' ? 'same-origin' : 'omit',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

const hostOf = (baseUrl: string) => new URL(baseUrl).host.toLowerCase();

/**
 * Makes sure this device has a sync token for the signed-in student. Call only right after the
 * portal accepted a sign-in or refresh, so the portal session is live. Does nothing when a token
 * for this school is still good, unless `force`.
 */
export async function linkTodoSync(force = false): Promise<boolean> {
  if (!enabled()) return false;
  const district = await loadDistrict();
  if (!district) return false;
  const host = hostOf(district.baseUrl);
  const saved = await loadSyncToken();
  if (!force && saved && saved.host === host && Date.parse(saved.expiresAt) - Date.now() > RELINK_BEFORE_MS) {
    useTodos.getState().bindAccount(saved.account);
    return true;
  }
  const jars = await portalCookieJars(district.baseUrl).catch(() => []);
  for (const jar of jars) {
    try {
      const res = await post('/api/sync/link', { portal: district.baseUrl, jar });
      if (!res.ok) continue;
      const out = (await res.json()) as { token: string; expiresAt: string; account: string };
      const token: SyncToken = { token: out.token, expiresAt: out.expiresAt, account: out.account, host };
      // A token for another student on this device (a switch we didn't see): their list stays on
      // the server, this one starts from this student's.
      if (saved && saved.account !== out.account) useTodos.getState().resetForNewAccount();
      await saveSyncToken(token);
      useTodos.getState().bindAccount(out.account);
      return true;
    } catch {
      // offline or the server is down: try again after the next refresh
    }
  }
  if (!saved) setStatus('not-linked');
  return !!saved;
}

let running: Promise<void> | null = null;
let again = false;

/** Sends local edits and pulls other devices' edits. Safe to call often; calls overlap into one. */
export function syncTodos(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

async function syncOnce(): Promise<void> {
  if (!enabled()) return setStatus('off');
  if (!useTodos.persist.hasHydrated()) await useTodos.persist.rehydrate();
  const saved = await loadSyncToken();
  if (!saved) return setStatus('not-linked');
  const store = useTodos.getState();
  if (store.account !== saved.account) store.bindAccount(saved.account);

  setStatus('syncing');
  try {
    // A few rounds at most: more local edits than one request holds, or more remote ones than one reply.
    for (let round = 0; round < 20; round++) {
      const s = useTodos.getState();
      const sent = pendingChanges(s, LIMITS.changesPerRequest);
      const res = await post('/api/sync/todos', { since: s.cursor, changes: sent }, saved.token);
      if (res.status === 401) {
        // Expired or no longer valid: link again after the next successful refresh.
        await clearSyncToken();
        return setStatus('not-linked');
      }
      if (!res.ok) return setStatus('error');
      const out = (await res.json()) as SyncResponse;
      // The account may have changed while the request was out (sign-out, switch): drop the reply.
      if (useTodos.getState().account !== saved.account) return;
      useTodos.getState().confirmSent(sent);
      useTodos.getState().applyServer(out.changes, out.cursor);
      const left = pendingChanges(useTodos.getState(), 1).length;
      if (!out.more && (!left || !sent.length)) break;
    }
    setStatus('synced');
  } catch {
    setStatus('offline');
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let watching = false;

/** Syncs a moment after each edit to the list. Call once at startup. */
export function watchTodoEdits(): void {
  if (watching) return;
  watching = true;
  useTodos.subscribe((s, prev) => {
    if (s.dirty === prev.dirty || !s.dirty.length) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void syncTodos();
    }, DEBOUNCE_MS);
  });
}

/** After the portal accepted a sign-in or refresh: link if needed, then sync. Never throws. */
export async function afterPortalSuccess(): Promise<void> {
  try {
    if (await linkTodoSync()) await syncTodos();
  } catch {
    // sync is best-effort; the list works without it
  }
}

/**
 * Another student is signing in on this device, or the student signed out: sends what is unsent,
 * then forgets the token and empties the list if it was synced (it stays on the server). A list
 * that was never synced is kept, as before sync existed.
 */
export async function leaveTodoSync(): Promise<void> {
  try {
    if ((await loadSyncToken()) && enabled()) await syncTodos();
  } catch {
    // best-effort
  }
  await clearSyncToken().catch(() => {});
  if (useTodos.getState().account) useTodos.getState().resetForNewAccount();
  setStatus('not-linked');
}
