// Loads saved grades on launch and refreshes them on launch and whenever the app comes back.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { hydrate, refresh } from './refresh';

export function useAutoRefresh(): void {
  useEffect(() => {
    void hydrate().then(() => refresh('launch'));
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh('foreground');
    });
    return () => sub.remove();
  }, []);
}
