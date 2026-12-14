// Planner maths: which bell schedule a day uses, the classes in it, personal events, school-day count.
import type { ScheduleEntry, SchoolClass } from '@/core/types';
import { DEMO_BELL_SCHEDULES, defaultDayType } from '@/mock/demo';
import { useGrades } from '@/state/grades';
import { useSettings, type PlannerEvent } from '@/storage/settings';

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

export const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);

/** Bell schedule id for a day: the user's "Change" pick, else the default for that weekday. null = no school. */
export function dayTypeFor(d: Date, overrides: Record<string, string>): string | null {
  const o = overrides[dayKey(d)];
  if (o === 'none') return null;
  return o ?? defaultDayType(d.getDay());
}

/** Classes for a day, in bell order, with times and rooms. Used by the planner and the widgets. */
export function entriesForDay(d: Date, classes?: SchoolClass[], overrides?: Record<string, string>): ScheduleEntry[] {
  const list = classes ?? useGrades.getState().classes;
  const type = dayTypeFor(d, overrides ?? useSettings.getState().dayTypes);
  const bell = type ? DEMO_BELL_SCHEDULES[type] : undefined;
  if (!bell) return [];
  return bell.periods.flatMap((p) => {
    const c = list.find((x) => x.period === p.period);
    return c ? [{ ...p, classId: c.id, name: c.name, room: c.room }] : [];
  });
}

/** School day number, counting weekdays since the first day (holidays aren't known yet). */
export function schoolDayNumber(d: Date, firstDay: string): number | null {
  const [y, m, dd] = firstDay.split('-').map(Number);
  let x = new Date(y, m - 1, dd);
  if (d < x) return null;
  let n = 0;
  while (x <= d) {
    if (x.getDay() !== 0 && x.getDay() !== 6) n++;
    x = addDays(x, 1);
  }
  return n;
}

export function occursOn(e: PlannerEvent, d: Date): boolean {
  const start = new Date(e.start);
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  if (d < s) return false;
  switch (e.repeat) {
    case 'none':
      return sameDay(s, d) || (d <= new Date(e.end) && d >= s);
    case 'daily':
      return true;
    case 'weekdays':
      return d.getDay() !== 0 && d.getDay() !== 6;
    case 'weekly':
      return d.getDay() === s.getDay();
    case 'monthly':
      return d.getDate() === s.getDate();
  }
}

/**
 * 12-hour clock time without AM/PM ("8:30", "1:05"). Takes a bell-schedule time ("08:30", "13:05")
 * or an ISO date string. Returns "" for anything it can't read, never "NaN:NaN".
 */
export const timeLabel = (time: string) => {
  let h: number;
  let m: number;
  const plain = /^(\d{1,2}):(\d{2})/.exec(time.trim());
  if (plain && !time.includes('T')) {
    h = Number(plain[1]);
    m = Number(plain[2]);
  } else {
    const d = new Date(time);
    if (Number.isNaN(d.getTime())) return '';
    h = d.getHours();
    m = d.getMinutes();
  }
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`;
};

export function relativeDays(due: Date, today: Date): string {
  const n = Math.round((addDays(due, 0).getTime() - addDays(today, 0).getTime()) / 86400000);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `in ${n} days`;
}
