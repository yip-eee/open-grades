// Android: Glance home screen widgets through expo-widgets, and the class countdown Live Update
// through the local class-countdown module (it advances itself with alarms, so it needs the whole day).
import { isAndroidCountdownRunning, startAndroidCountdown, stopAndroidCountdown } from '../../modules/class-countdown';
import GpaWidget from './android/GpaWidget';
import GradesWidget from './android/GradesWidget';
import NextClassWidget from './android/NextClassWidget';
import RecentWidget from './android/RecentWidget';
import type { CountdownDay, CountdownProps } from './model';
import type { WidgetBundle } from './publish';

export type { WidgetBundle } from './publish';

export function publishWidgets(b: WidgetBundle): void {
  GradesWidget.updateSnapshot(b.grades);
  publishSchedule(b.nextTimeline);
  GpaWidget.updateSnapshot(b.gpa);
  RecentWidget.updateSnapshot(b.recent);
}

export function publishSchedule(timeline: WidgetBundle['nextTimeline']): void {
  // No timelines on Android: show the state as of now (the widget lists times, so it stays useful).
  if (timeline.length > 0) NextClassWidget.updateSnapshot(timeline[0].props);
}

export function clearWidgets(): void {
  GradesWidget.updateSnapshot({ rows: [], accent: '#0F766E', accentDark: '#14B8A6', blurred: false, updated: '', empty: 'Open Open Grades to sign in' });
  GpaWidget.updateSnapshot({ unweighted: '—', weighted: '—', value: 0, max: 4, primaryLabel: 'Unweighted', primary: '—', classes: 0, accent: '#0F766E', accentDark: '#14B8A6', blurred: false });
  RecentWidget.updateSnapshot({ items: [], accent: '#0F766E', accentDark: '#14B8A6', blurred: false, empty: 'Open Open Grades to sign in' });
}

export async function startCountdown(_now: CountdownProps, day: CountdownDay): Promise<boolean> {
  if (day.segments.length === 0) return false;
  return startAndroidCountdown({ accent: day.accent, segments: day.segments });
}

export async function syncCountdown(now: CountdownProps | null, day: CountdownDay): Promise<void> {
  if (!isAndroidCountdownRunning()) return;
  // Refresh names/rooms/colours; the native side drops itself once the last class ends.
  if (now && day.segments.length > 0) startAndroidCountdown({ accent: day.accent, segments: day.segments });
}

export async function stopCountdown(): Promise<void> {
  stopAndroidCountdown();
}

export function countdownRunning(): boolean {
  return isAndroidCountdownRunning();
}
