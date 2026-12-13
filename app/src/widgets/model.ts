// Turns the app's grades, settings and schedule into the small, already-formatted props each widget
// and the class countdown show. Widget layouts can't call functions or format anything themselves
// (they run in an isolated runtime), so every string they show is built here.
// Pure TypeScript (no React Native), so it runs in Vitest.
import type { Assignment, SchoolClass } from '@/core/types';
import { classWindow, toDayPeriods, transitions, type DayPeriod } from './schedule';
import type { ScheduleEntry } from '@/core/types';

import { PALETTES, inkOn } from '@/theme/palettes';

/** The default (Transit) class colours, used when no palette is passed. */
export const WIDGET_CLASS_COLORS = PALETTES.transit.colors;

export const MASK = '•••';
export const URL_SCHEME = 'opengrades://';

export type Trend = 'up' | 'down' | 'same' | 'none';

export interface GradeRow {
  id: string;
  name: string;
  /** What the student chose to see: "A-", "91%", or "A- · 91%". Masked when grades are hidden in widgets. */
  grade: string;
  letter: string;
  percent: string;
  /** 0..1 for progress bars, clamped. */
  fraction: number;
  trend: Trend;
  color: string;
  /** Text colour on `color` (white or near-black), for the period square. */
  ink: string;
  /** Period number for the square ("" when the portal has none). */
  period: string;
  missing: number;
  url: string;
}

export interface GradesWidgetProps {
  rows: GradeRow[];
  accent: string;
  /** The accent lifted so it reads on a dark background (dark-mode widgets, Live Activity). */
  accentDark: string;
  blurred: boolean;
  updated: string; // "Updated 3:42 PM" or ""
  empty: string; // shown when there are no rows
}

export interface NextClassWidgetProps {
  state: 'class' | 'passing' | 'before' | 'done' | 'none';
  headline: string; // "Now", "Up next", "Done for today", "No school today"
  title: string;
  room: string;
  period: string;
  startMs: number;
  endMs: number;
  timeRange: string; // "9:33 – 10:30 AM"
  nextTitle: string;
  nextRoom: string;
  nextTime: string; // "10:46 AM"
  upcoming: { id: string; title: string; room: string; time: string; color: string; ink: string; period: string }[];
  /** Colour of the current (or next) class and its text colour. */
  color: string;
  ink: string;
  accent: string;
  /** The accent lifted so it reads on a dark background (dark-mode widgets, Live Activity). */
  accentDark: string;
  url: string;
}

export interface GpaWidgetProps {
  unweighted: string; // "3.85" or "—"
  weighted: string;
  /** Number for the lock-screen gauge, 0..max. */
  value: number;
  max: number;
  primaryLabel: string; // "Unweighted" or "Weighted"
  primary: string;
  classes: number;
  accent: string;
  /** The accent lifted so it reads on a dark background (dark-mode widgets, Live Activity). */
  accentDark: string;
  blurred: boolean;
}

export interface RecentItem {
  id: string;
  classId: string;
  className: string;
  name: string;
  score: string; // "18/20"
  percent: string; // "90%"
  date: string; // "Dec 11"
  color: string;
  ink: string;
  period: string;
  url: string;
}

export interface RecentWidgetProps {
  items: RecentItem[];
  accent: string;
  /** The accent lifted so it reads on a dark background (dark-mode widgets, Live Activity). */
  accentDark: string;
  blurred: boolean;
  empty: string;
}

/** Props for the iOS Live Activity and the Android Live Update. */
export interface CountdownProps {
  mode: 'class' | 'passing';
  title: string; // current class, or the next class while passing
  room: string;
  period: string;
  startMs: number; // countdown range: class start..end, or passing start..next class start
  endMs: number;
  endLabel: string; // "ends 10:30" / "starts 10:46"
  nextTitle: string;
  nextRoom: string;
  nextLabel: string; // "10:46 AM"
  dayIndex: number; // 1-based position of this class in the day
  dayTotal: number;
  /** Class colour for the period square, and its text colour. */
  color: string;
  ink: string;
  accent: string;
  /** The accent lifted so it reads on a dark background (dark-mode widgets, Live Activity). */
  accentDark: string;
}

export interface WidgetInputs {
  now: Date;
  classes: SchoolClass[];
  assignments: Record<string, Assignment[]>;
  prefs: Record<string, { nickname?: string; color?: string; hidden?: boolean; order?: number }>;
  /** Automatic class colours from the palette picked in Settings (default Lagoon). */
  palette?: string[];
  gradeDisplay: 'letter' | 'percent' | 'both' | 'points';
  decimals: number;
  /** Grade points for a letter on the student's scale (for the 'points' display), e.g. 'A-' -> 4. */
  pointsFor?: (letter: string) => number | null;
  blur: boolean;
  accent: string;
  fetchedAt?: string;
  gpa: { unweighted: number | null; weighted: number | null; primary: 'unweighted' | 'weighted' | 'uc' };
  today: ScheduleEntry[];
}

// ---------- formatting ----------

/** Mixes a hex color toward white until it has enough contrast on a near-black background. */
export function legibleOnDark(hex: string, minLuminance = 0.3): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let c = rgb;
  for (let t = 0; t <= 1 && lum(c) < minLuminance; t += 0.05) {
    c = rgb.map((v) => Math.round(v + (255 - v) * t));
  }
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function clockLabel(ms: number, withMeridiem = true): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return withMeridiem ? `${h12}:${m} ${h < 12 ? 'AM' : 'PM'}` : `${h12}:${m}`;
}

export function rangeLabel(start: number, end: number): string {
  const sameHalf = new Date(start).getHours() < 12 === new Date(end).getHours() < 12;
  return `${clockLabel(start, !sameHalf)} – ${clockLabel(end)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-11" -> "Dec 11". Unknown formats pass through. */
export function shortDate(iso: string | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${MONTHS[Number(m[2]) - 1] ?? ''} ${Number(m[3])}`.trim();
}

function fmtPercent(p: number | null | undefined, decimals: number): string {
  if (p == null || !Number.isFinite(p)) return '—';
  return `${p.toFixed(decimals)}%`;
}

function fmtGpa(g: number | null): string {
  return g == null || !Number.isFinite(g) ? '—' : g.toFixed(2);
}

function gradeText(letter: string, percent: string, display: WidgetInputs['gradeDisplay'], pointsFor?: WidgetInputs['pointsFor']): string {
  const hasLetter = letter !== '' && letter !== '—';
  const hasPercent = percent !== '—';
  if (display === 'points') {
    const pts = hasLetter && pointsFor ? pointsFor(letter) : null;
    if (pts != null && Number.isFinite(pts)) return `${pts.toFixed(1)} · ${letter}`;
    display = 'both';
  }
  if (display === 'letter') return hasLetter ? letter : percent;
  if (display === 'percent') return hasPercent ? percent : letter || '—';
  if (hasLetter && hasPercent) return `${letter} · ${percent}`;
  return hasLetter ? letter : percent;
}

// ---------- builders ----------

interface OrderedClass extends SchoolClass {
  title: string;
  color: string;
}

/** Same order, colours and nicknames as the Grades tab. Hidden classes are left out unless asked for. */
export function orderedClasses(inputs: Pick<WidgetInputs, 'classes' | 'prefs' | 'palette'>, includeHidden = false): OrderedClass[] {
  const { classes, prefs } = inputs;
  const colors = inputs.palette?.length ? inputs.palette : WIDGET_CLASS_COLORS;
  const sorted = [...classes].sort((a, b) => {
    const oa = prefs[a.id]?.order ?? Number(a.period ?? 99);
    const ob = prefs[b.id]?.order ?? Number(b.period ?? 99);
    return (Number.isFinite(oa) ? oa : 99) - (Number.isFinite(ob) ? ob : 99);
  });
  return sorted
    .map((c, i) => ({
      ...c,
      title: prefs[c.id]?.nickname?.trim() || c.name,
      color: prefs[c.id]?.color ?? colors[i % colors.length],
    }))
    .filter((c) => includeHidden || !prefs[c.id]?.hidden);
}

export function buildGrades(inputs: WidgetInputs): GradesWidgetProps {
  const rows: GradeRow[] = orderedClasses(inputs).map((c) => {
    const percent = fmtPercent(c.percent, inputs.decimals);
    const letter = c.letter?.trim() || '';
    const fraction = c.percent == null ? 0 : Math.max(0, Math.min(1, c.percent / 100));
    return {
      id: c.id,
      name: c.title,
      grade: inputs.blur ? MASK : gradeText(letter, percent, inputs.gradeDisplay, inputs.pointsFor),
      letter: inputs.blur ? MASK : letter || '—',
      percent: inputs.blur ? MASK : percent,
      fraction: inputs.blur ? 0 : fraction,
      trend: inputs.blur ? 'none' : (c.trend ?? 'none'),
      color: c.color,
      ink: inkOn(c.color),
      period: c.period ?? '',
      missing: inputs.blur ? 0 : (c.missingCount ?? 0),
      url: `${URL_SCHEME}class/${encodeURIComponent(c.id)}`,
    };
  });
  return {
    rows,
    accent: inputs.accent,
    accentDark: legibleOnDark(inputs.accent),
    blurred: inputs.blur,
    updated: inputs.fetchedAt ? `Updated ${clockLabel(Date.parse(inputs.fetchedAt))}` : '',
    empty: inputs.classes.length === 0 ? 'Open Open Grades to sign in' : 'All classes are hidden',
  };
}

function periodTitle(p: DayPeriod, byId: Map<string, OrderedClass>): string {
  return (p.classId && byId.get(p.classId)?.title) || p.name;
}

/** Next-class props as they should look at `at`. */
export function buildNextClassAt(inputs: WidgetInputs, periods: DayPeriod[], at: number): NextClassWidgetProps {
  // Hidden classes still have a schedule slot, with their nickname and colour.
  const byId = new Map(orderedClasses(inputs, true).map((c) => [c.id, c] as const));
  const w = classWindow(periods, at);
  const colorOf = (p: DayPeriod) => (p.classId && byId.get(p.classId)?.color) || inputs.accent;
  const base = {
    accent: inputs.accent,
    accentDark: legibleOnDark(inputs.accent),
    upcoming: periods
      .filter((p) => p.end > at && p !== w.current)
      .slice(0, 6)
      .map((p) => ({
        id: `${p.period}-${p.start}`,
        title: periodTitle(p, byId),
        room: p.room ?? '',
        time: clockLabel(p.start, false),
        color: colorOf(p),
        ink: inkOn(colorOf(p)),
        period: p.period ?? '',
      })),
  };
  const tint = (p: DayPeriod | undefined) => {
    const color = p ? colorOf(p) : inputs.accent;
    return { color, ink: inkOn(color) };
  };
  const empty = { title: '', room: '', period: '', startMs: 0, endMs: 0, timeRange: '', nextTitle: '', nextRoom: '', nextTime: '' };

  if (periods.length === 0) {
    return { ...base, ...empty, ...tint(undefined), state: 'none', headline: 'No classes today', url: `${URL_SCHEME}planner` };
  }
  if (w.dayOver) {
    return { ...base, ...empty, ...tint(undefined), state: 'done', headline: 'Done for today', url: `${URL_SCHEME}planner` };
  }
  const nextBits = (n: DayPeriod | undefined) =>
    n ? { nextTitle: periodTitle(n, byId), nextRoom: n.room ?? '', nextTime: clockLabel(n.start) } : { nextTitle: '', nextRoom: '', nextTime: '' };

  if (w.current) {
    const c = w.current;
    return {
      ...base,
      ...tint(c),
      state: 'class',
      headline: 'Now',
      title: periodTitle(c, byId),
      room: c.room ?? '',
      period: c.period,
      startMs: c.start,
      endMs: c.end,
      timeRange: rangeLabel(c.start, c.end),
      ...nextBits(w.next),
      url: c.classId ? `${URL_SCHEME}class/${encodeURIComponent(c.classId)}` : `${URL_SCHEME}planner`,
    };
  }
  const n = w.next!;
  const after = periods.find((p) => p.start > n.start);
  return {
    ...base,
    ...tint(n),
    state: w.passingSince != null ? 'passing' : 'before',
    headline: 'Up next',
    title: periodTitle(n, byId),
    room: n.room ?? '',
    period: n.period,
    startMs: w.passingSince ?? at,
    endMs: n.start,
    timeRange: rangeLabel(n.start, n.end),
    ...nextBits(after),
    url: n.classId ? `${URL_SCHEME}class/${encodeURIComponent(n.classId)}` : `${URL_SCHEME}planner`,
  };
}

/** A timeline for iOS: one entry now and one at every class start and end for the rest of today. */
export function buildNextClassTimeline(inputs: WidgetInputs): { date: Date; props: NextClassWidgetProps }[] {
  const now = inputs.now.getTime();
  const periods = toDayPeriods(inputs.today, inputs.now);
  const entries = [{ date: new Date(now), props: buildNextClassAt(inputs, periods, now) }];
  for (const t of transitions(periods, now)) entries.push({ date: new Date(t), props: buildNextClassAt(inputs, periods, t) });
  return entries;
}

export function buildGpa(inputs: WidgetInputs): GpaWidgetProps {
  const { unweighted, weighted, primary } = inputs.gpa;
  const primaryValue = primary === 'unweighted' ? unweighted : weighted;
  const max = primary === 'unweighted' ? 4 : 5;
  return {
    unweighted: inputs.blur ? MASK : fmtGpa(unweighted),
    weighted: inputs.blur ? MASK : fmtGpa(weighted),
    value: inputs.blur || primaryValue == null ? 0 : Math.max(0, Math.min(max, primaryValue)),
    max,
    primaryLabel: primary === 'unweighted' ? 'Unweighted' : primary === 'uc' ? 'UC' : 'Weighted',
    primary: inputs.blur ? MASK : fmtGpa(primaryValue),
    classes: inputs.classes.filter((c) => c.letter || c.percent != null).length,
    accent: inputs.accent,
    accentDark: legibleOnDark(inputs.accent),
    blurred: inputs.blur,
  };
}

/** The most recently graded assignments across visible classes, newest first. */
export function buildRecent(inputs: WidgetInputs, limit = 7): RecentWidgetProps {
  const classes = new Map(orderedClasses(inputs).map((c) => [c.id, c] as const));
  const graded: Assignment[] = [];
  for (const [classId, list] of Object.entries(inputs.assignments)) {
    if (!classes.has(classId)) continue;
    for (const a of list) if (a.points != null && !a.excused) graded.push(a);
  }
  const when = (a: Assignment) => a.gradedDate ?? a.dueDate ?? '';
  graded.sort((a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0));
  const items: RecentItem[] = graded.slice(0, limit).map((a) => {
    const c = classes.get(a.classId)!;
    const pct = a.maxPoints && a.maxPoints > 0 && a.points != null ? (a.points / a.maxPoints) * 100 : null;
    return {
      id: `${a.classId}:${a.id}`,
      classId: a.classId,
      className: c.title,
      name: a.name,
      score: inputs.blur ? MASK : a.maxPoints != null ? `${trim(a.points!)}/${trim(a.maxPoints)}` : `${trim(a.points!)}`,
      percent: inputs.blur ? MASK : fmtPercent(pct, 0),
      date: shortDate(when(a)),
      color: c.color,
      ink: inkOn(c.color),
      period: c.period ?? '',
      url: `${URL_SCHEME}class/${encodeURIComponent(a.classId)}`,
    };
  });
  return { items, accent: inputs.accent, accentDark: legibleOnDark(inputs.accent), blurred: inputs.blur, empty: 'No graded work yet' };
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * Countdown props at `at`, or null outside school hours (before the first class's passing time
 * and after the last class). Before the first class it counts down to the first bell from `at`.
 */
export function buildCountdown(inputs: WidgetInputs, at = inputs.now.getTime()): CountdownProps | null {
  const periods = toDayPeriods(inputs.today, inputs.now);
  const w = classWindow(periods, at);
  if (!w.current && !w.next) return null;
  const byId = new Map(orderedClasses(inputs, true).map((c) => [c.id, c] as const));
  const title = (p: DayPeriod) => periodTitle(p, byId);
  const tint = (p: DayPeriod) => {
    const color = (p.classId && byId.get(p.classId)?.color) || inputs.accent;
    return { color, ink: inkOn(color) };
  };
  if (w.current) {
    const c = w.current;
    const n = w.next;
    return {
      mode: 'class',
      title: title(c),
      room: c.room ?? '',
      period: c.period,
      startMs: c.start,
      endMs: c.end,
      endLabel: `ends ${clockLabel(c.end)}`,
      nextTitle: n ? title(n) : '',
      nextRoom: n?.room ?? '',
      nextLabel: n ? clockLabel(n.start) : '',
      dayIndex: periods.indexOf(c) + 1,
      dayTotal: periods.length,
      ...tint(c),
      accent: inputs.accent,
      accentDark: legibleOnDark(inputs.accent),
    };
  }
  const n = w.next!;
  const after = periods.find((p) => p.start > n.start);
  return {
    mode: 'passing',
    title: title(n),
    room: n.room ?? '',
    period: n.period,
    startMs: w.passingSince ?? at,
    endMs: n.start,
    endLabel: `starts ${clockLabel(n.start)}`,
    nextTitle: after ? title(after) : '',
    nextRoom: after?.room ?? '',
    nextLabel: after ? clockLabel(after.start) : '',
    dayIndex: periods.indexOf(n) + 1,
    dayTotal: periods.length,
    ...tint(n),
    accent: inputs.accent,
    accentDark: legibleOnDark(inputs.accent),
  };
}

/** The whole day for the Android Live Update, which advances itself with alarms. */
export interface CountdownDay {
  title: string;
  accent: string;
  segments: { title: string; room: string; period: string; start: number; end: number; color: string }[];
}

export function buildCountdownDay(inputs: WidgetInputs): CountdownDay {
  const periods = toDayPeriods(inputs.today, inputs.now);
  const byId = new Map(orderedClasses(inputs, true).map((c) => [c.id, c] as const));
  return {
    title: 'Class countdown',
    accent: inputs.accent,
    segments: periods.map((p) => ({
      title: periodTitle(p, byId),
      room: p.room ?? '',
      period: p.period,
      start: p.start,
      end: p.end,
      color: (p.classId && byId.get(p.classId)?.color) || inputs.accent,
    })),
  };
}
