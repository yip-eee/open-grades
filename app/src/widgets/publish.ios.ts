// iOS: WidgetKit widgets and the ActivityKit Live Activity, through expo-widgets.
import ClassCountdown from './ios/ClassCountdown';
import GpaWidget from './ios/GpaWidget';
import GradesWidget from './ios/GradesWidget';
import NextClassWidget from './ios/NextClassWidget';
import RecentWidget from './ios/RecentWidget';
import type { CountdownDay, CountdownProps } from './model';
import type { WidgetBundle } from './publish';

export type { WidgetBundle } from './publish';

let lastFocusOptions = '';

export function publishWidgets(b: WidgetBundle): void {
  GradesWidget.updateSnapshot(b.grades);
  // Classes the student can pick when editing the grades widget ("show one class").
  const options = [{ name: 'All classes', value: 'all' }, ...b.grades.rows.map((r) => ({ name: r.name, value: r.id }))];
  const key = JSON.stringify(options);
  if (key !== lastFocusOptions) {
    GradesWidget.setConfigurationParameterEnum('focus', options);
    lastFocusOptions = key;
  }
  publishSchedule(b.nextTimeline);
  GpaWidget.updateSnapshot(b.gpa);
  RecentWidget.updateSnapshot(b.recent);
}

export function publishSchedule(timeline: WidgetBundle['nextTimeline']): void {
  NextClassWidget.updateTimeline(timeline);
}

export function clearWidgets(): void {
  GradesWidget.updateSnapshot({ rows: [], accent: '#0F766E', accentDark: '#14B8A6', blurred: false, updated: '', empty: 'Open Open Grades to sign in' });
  GradesWidget.setConfigurationParameterEnum('focus', [{ name: 'All classes', value: 'all' }]);
  lastFocusOptions = '';
  GpaWidget.updateSnapshot({ unweighted: '—', weighted: '—', value: 0, max: 4, primaryLabel: 'Unweighted', primary: '—', classes: 0, accent: '#0F766E', accentDark: '#14B8A6', blurred: false });
  RecentWidget.updateSnapshot({ items: [], accent: '#0F766E', accentDark: '#14B8A6', blurred: false, empty: 'Open Open Grades to sign in' });
}

const URL = 'opengrades://planner';

export async function startCountdown(now: CountdownProps, _day: CountdownDay): Promise<boolean> {
  const running = ClassCountdown.getInstances();
  if (running.length > 0) {
    await running[0].update(now, new Date(now.endMs));
    for (const extra of running.slice(1)) await extra.end('immediate');
    return true;
  }
  ClassCountdown.start(now, URL, new Date(now.endMs));
  return true;
}

export async function syncCountdown(now: CountdownProps | null, _day: CountdownDay): Promise<void> {
  const running = ClassCountdown.getInstances();
  if (running.length === 0) return;
  if (!now) {
    // School's out: end it and let iOS remove it.
    for (const a of running) await a.end('default');
    return;
  }
  for (const a of running) await a.update(now, new Date(now.endMs));
}

export async function stopCountdown(): Promise<void> {
  for (const a of ClassCountdown.getInstances()) await a.end('immediate');
}

export function countdownRunning(): boolean {
  return ClassCountdown.getInstances().length > 0;
}
