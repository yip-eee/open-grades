// Background work. Imported from index.ts so tasks are defined before the app renders.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { refresh } from './sync/refresh';

export const REFRESH_TASK = 'grades-refresh';
export const NUDGE_TASK = 'nudge-push';

// Periodic refresh: WorkManager on Android, BGTaskScheduler on iOS (iOS picks the timing).
TaskManager.defineTask(REFRESH_TASK, async () => {
  try {
    await refresh('background');
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// Silent push from the nudge server wakes the app to refresh. The push carries no data.
TaskManager.defineTask<Notifications.NotificationTaskPayload>(NUDGE_TASK, async ({ error }) => {
  if (error) return;
  try {
    await refresh('nudge');
  } catch {
    // TODO: record the failure for the in-app parser health banner
  }
});

export async function registerBackgroundWork(): Promise<void> {
  // TODO: call once after sign-in. Android: 60-120 min is polite to district servers.
  await BackgroundTask.registerTaskAsync(REFRESH_TASK, { minimumInterval: 60 });
  await Notifications.registerTaskAsync(NUDGE_TASK);
}
