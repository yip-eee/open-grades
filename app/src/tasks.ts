// Web build: background tasks and silent pushes don't exist in the browser.
// The real tasks live in tasks.native.ts (Metro picks it on iOS and Android).

export const REFRESH_TASK = 'grades-refresh';
export const NUDGE_TASK = 'nudge-push';

export async function registerBackgroundWork(): Promise<void> {
  // No-op on web.
}
