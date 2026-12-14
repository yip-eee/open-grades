// Loads saved grades on launch and refreshes them on launch and whenever the app comes back.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { loadCredentials } from '@/storage/secure';
import { nudgeServerUrl, useSettings } from '@/storage/settings';
import { hydrate, refresh } from './refresh';
import { syncTodos, watchTodoEdits } from './todo-sync';

// Keeps this phone registered with the nudge server (it only gets the push token). Signed-in
// phones from before the server was on by default register here on their next launch.
async function keepNudgeRegistration(): Promise<void> {
  // Wait for saved settings, so someone who turned the server off isn't registered from the defaults.
  if (!useSettings.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const done = useSettings.persist.onFinishHydration(() => {
        done();
        resolve();
      });
    });
  }
  const url = nudgeServerUrl(useSettings.getState().nudgeServer);
  if (!url || !(await loadCredentials())) return;
  const { registerWithNudgeServer } = await import('@/push/nudge');
  await registerWithNudgeServer(url);
}

export function useAutoRefresh(): void {
  useEffect(() => {
    watchTodoEdits();
    void hydrate().then(() => {
      void refresh('launch');
      void syncTodos().catch(() => {}); // works even when the portal refresh can't (e.g. web after a reload)
      keepNudgeRegistration().catch(() => {});
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void refresh('foreground');
      void syncTodos().catch(() => {});
      // At most one request a day (nudge.ts keeps a marker). Without this, a phone that is only
      // ever resumed, never relaunched, would drop off the server after 30 days.
      keepNudgeRegistration().catch(() => {});
    });
    return () => sub.remove();
  }, []);
}
