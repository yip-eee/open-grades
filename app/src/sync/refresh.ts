// One refresh cycle: sign in if needed -> fetch -> save -> diff -> notify.
// Called on launch, when the app comes back to the foreground, pull-to-refresh, the background task
// and nudge pushes. The person signs in once; after that the saved sign-in is reused silently.
import { AeriesAdapter, type PortalData } from '@/core/adapters/aeries';
import { diffSnapshots } from '@/core/diff';
import { createFetchClient, NetworkError } from '@/core/http';
import { LoginError } from '@/core/portal';
import { newAttendanceAlerts } from '@/core/attendance';
import { buildSnapshot } from '@/core/snapshot';
import { loadSnapshot, saveSnapshot, wipeAll } from '@/storage/db';
import { loadDistrict } from '@/storage/district';
import { clearCredentials, loadCredentials } from '@/storage/secure';
import { useSettings } from '@/storage/settings';
import { useGrades } from '@/state/grades';
import { useAttendance } from '@/features/attendance';
import { notifyAttendance, notifyChanges } from './notify';
import { useWebSession } from './web-session';

export type RefreshReason = 'launch' | 'foreground' | 'pull' | 'background' | 'nudge' | 'sign-in';

export interface RefreshResult {
  ok: boolean;
  changes: number;
  error?: 'signed-out' | 'login' | 'parse' | 'network' | 'busy' | 'too-soon';
}

const MIN_GAP_MS = 5 * 60 * 1000; // be gentle on district servers
let lastRefreshAt = 0;
let running: Promise<RefreshResult> | null = null;

/** Loads the saved grades into the screens. Call once on launch, before the first refresh. */
export async function hydrate(): Promise<void> {
  const snap = await loadSnapshot();
  if (snap) {
    useGrades.getState().applySnapshot(snap);
    useAttendance.getState().setRecords(snap.attendance ?? []);
  }
  if (!(await loadCredentials())) useGrades.getState().setStatus('signed-out');
  useGrades.getState().setHydrated();
}

export function refresh(reason: RefreshReason): Promise<RefreshResult> {
  if (running) return running.then(() => ({ ok: false, changes: 0, error: 'busy' as const }));
  const forced = reason === 'pull' || reason === 'sign-in';
  if (!forced && Date.now() - lastRefreshAt < MIN_GAP_MS) return Promise.resolve({ ok: true, changes: 0, error: 'too-soon' });
  running = doRefresh(reason).finally(() => {
    running = null;
  });
  return running;
}

async function doRefresh(reason: RefreshReason): Promise<RefreshResult> {
  const store = useGrades.getState();
  const district = await loadDistrict();
  const credentials = district ? await loadCredentials(district.baseUrl) : null;
  if (!credentials || !district) {
    store.setStatus('signed-out');
    return { ok: false, changes: 0, error: 'signed-out' };
  }
  const background = reason === 'background' || reason === 'nudge';
  store.setStatus('syncing');

  let data: PortalData | null = null;
  try {
    const adapter = new AeriesAdapter(district, createFetchClient());
    if (!(await adapter.isSessionValid())) {
      if (credentials.kind !== 'password') throw new LoginError('sso');
      await adapter.login(credentials);
    }
    data = await adapter.fetchAll();
  } catch (e) {
    if (e instanceof NetworkError) {
      store.setStatus('offline');
      return { ok: false, changes: 0, error: 'network' };
    }
    if (!(e instanceof LoginError)) {
      store.setStatus('error');
      return { ok: false, changes: 0, error: 'parse' };
    }
    if (e.message === 'bad-password') {
      // The password was changed on the portal. Ask once; don't keep retrying a wrong password.
      store.setStatus('needs-sign-in');
      return { ok: false, changes: 0, error: 'login' };
    }
    // SSO accounts (and anything the plain sign-in couldn't do) go through the hidden web view.
    // That needs the app on screen, so background runs just wait for the next foreground.
    if (background) {
      store.setStatus('idle');
      return { ok: false, changes: 0, error: 'login' };
    }
    data = await useWebSession.getState().request();
    if (!data) {
      store.setStatus('needs-sign-in');
      return { ok: false, changes: 0, error: 'login' };
    }
  }

  const changes = await commit(data, background);
  lastRefreshAt = Date.now();
  store.setStatus('idle');
  return { ok: true, changes };
}

/** Saves a refresh, updates the screens and alerts about changes. Returns the number of changes. */
export async function commit(data: PortalData, alert: boolean): Promise<number> {
  const previous = await loadSnapshot();
  const next = buildSnapshot(data, previous);
  const changes = diffSnapshots(previous, next);
  const absences = newAttendanceAlerts(previous?.attendance, next.attendance ?? []);
  await saveSnapshot(next);
  useGrades.getState().applySnapshot(next);
  useAttendance.getState().setRecords(next.attendance ?? []);
  if (alert) {
    try {
      await notifyChanges(changes, next.classes);
      await notifyAttendance(absences, next.classes);
    } catch {
      // notifications are best-effort
    }
  }
  return changes.length;
}

/** Forgets the sign-in and every saved grade on this phone. */
export async function signOut(): Promise<void> {
  const { nudgeServer } = useSettings.getState();
  if (nudgeServer.enabled && nudgeServer.url) {
    try {
      const { unregisterFromNudgeServer } = await import('@/push/nudge');
      await unregisterFromNudgeServer(nudgeServer.url);
    } catch {
      // best-effort
    }
  }
  await clearCredentials();
  await wipeAll();
  useGrades.getState().clear();
  useAttendance.getState().setRecords([]);
  lastRefreshAt = 0;
}
