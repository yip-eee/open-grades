// Web (and type) version of the platform publishers: widgets and Live Activities don't exist there.
// Metro picks publish.ios.ts / publish.android.ts on phones; all three export the same functions.
import type { CountdownDay, CountdownProps, GpaWidgetProps, GradesWidgetProps, NextClassWidgetProps, RecentWidgetProps } from './model';

export interface WidgetBundle {
  grades: GradesWidgetProps;
  nextTimeline: { date: Date; props: NextClassWidgetProps }[];
  gpa: GpaWidgetProps;
  recent: RecentWidgetProps;
}

export function publishWidgets(_bundle: WidgetBundle): void {}
export function publishSchedule(_timeline: WidgetBundle['nextTimeline']): void {}
export function clearWidgets(): void {}
export async function startCountdown(_now: CountdownProps, _day: CountdownDay): Promise<boolean> {
  return false;
}
export async function syncCountdown(_now: CountdownProps | null, _day: CountdownDay): Promise<void> {}
export async function stopCountdown(): Promise<void> {}
export function countdownRunning(): boolean {
  return false;
}
