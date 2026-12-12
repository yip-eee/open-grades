// Today's classes as real times, for the next-class widget and the class countdown.
// Pure TypeScript (no React Native), so it runs in Vitest.
import type { ScheduleEntry } from '@/core/types';

/** One class (or block) today, with absolute times in epoch milliseconds. */
export interface DayPeriod {
  period: string;
  name: string;
  room?: string;
  classId?: string;
  start: number;
  end: number;
}

/** Where "now" falls in the school day. */
export interface ClassWindow {
  /** The class happening right now, if any. */
  current?: DayPeriod;
  /** The next class that hasn't started yet. */
  next?: DayPeriod;
  /** End of the class before `next` (start of the passing period), when in a passing period. */
  passingSince?: number;
  /** True once the last class of the day has ended. */
  dayOver: boolean;
}

/** "08:05" on the given day, as epoch ms in the phone's time zone. NaN when the text isn't a time. */
export function timeOn(day: Date, hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, min, 0, 0);
  return d.getTime();
}

/** Turns schedule entries into today's periods, sorted by start. Entries for other weekdays and bad times are dropped. */
export function toDayPeriods(entries: ScheduleEntry[], day: Date): DayPeriod[] {
  const weekday = day.getDay();
  const out: DayPeriod[] = [];
  for (const e of entries) {
    if (e.days && e.days.length > 0 && !e.days.includes(weekday)) continue;
    const start = timeOn(day, e.start);
    const end = timeOn(day, e.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    out.push({ period: e.period, name: e.name, room: e.room, classId: e.classId, start, end });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Finds the current and next class at `now`. */
export function classWindow(periods: DayPeriod[], now: number): ClassWindow {
  let current: DayPeriod | undefined;
  let next: DayPeriod | undefined;
  let lastEnded: DayPeriod | undefined;
  for (const p of periods) {
    if (p.start <= now && now < p.end) current = p;
    else if (p.end <= now) lastEnded = p;
    else if (p.start > now && !next) next = p;
  }
  const dayOver = periods.length > 0 && !current && !next;
  const passingSince = !current && next && lastEnded ? lastEnded.end : undefined;
  return { current, next, passingSince, dayOver };
}

/** Every moment the window changes (each start and end), after `from`. Used for widget timelines and alarms. */
export function transitions(periods: DayPeriod[], from: number): number[] {
  const set = new Set<number>();
  for (const p of periods) {
    if (p.start > from) set.add(p.start);
    if (p.end > from) set.add(p.end);
  }
  return [...set].sort((a, b) => a - b);
}
