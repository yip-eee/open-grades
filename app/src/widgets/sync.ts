// Keeps the widgets and the class countdown in step with the app's data.
// It listens to the grades and settings stores, so nothing else has to remember to call it: every
// refresh (foreground, pull, background task, nudge push) that updates the grade store updates the
// widgets too. Widgets only ever see the small, pre-formatted props built in ./model.ts.
import { paletteColors } from '@/theme/palettes';
import { AppState, Platform } from 'react-native';
import { gpaDetail, gradePoints, type GpaCourse, type GpaMode } from '@/core/grades';
import type { ScheduleEntry } from '@/core/types';
import { buildScale, resolveLevel } from '@/features/gpa';
import { entriesForDay } from '@/features/planner';
import { useGrades } from '@/state/grades';
import { useSettings } from '@/storage/settings';
import {
  buildCountdown,
  buildCountdownDay,
  buildGpa,
  buildGrades,
  buildNextClassTimeline,
  buildRecent,
  type WidgetInputs,
} from './model';
import * as publish from './publish';

type ScheduleSource = (day: Date) => ScheduleEntry[];

let scheduleSource: ScheduleSource = (day) => entriesForDay(day);

/** Lets the app swap where today's bell schedule comes from (for example a real portal schedule). */
export function setScheduleSource(fn: ScheduleSource): void {
  scheduleSource = fn;
  scheduleUpdate();
}

/** GPA the same way the GPA screen does it: the student's scale, overrides and past courses. */
function computeGpa(): WidgetInputs['gpa'] {
  const g = useSettings.getState().gpa;
  const prefs = useSettings.getState().classes;
  const scale = buildScale(g);
  const current: GpaCourse[] = useGrades
    .getState()
    .classes.filter((c) => !prefs[c.id]?.hidden && (c.letter || c.percent != null))
    .map((c) => {
      const o = g.courses[c.id] ?? {};
      const level = resolveLevel(o.level, c.name);
      return {
        name: c.name,
        letter: o.letter ?? c.letter ?? '',
        credits: o.credits ?? g.defaultCredits,
        level: level === 'exclude' ? 'regular' : level,
        countsForGpa: level !== 'exclude',
      };
    });
  const past: GpaCourse[] = g.pastCourses.map((p) => {
    const level = resolveLevel(p.level, p.name);
    return {
      name: p.name,
      letter: p.letter,
      credits: p.credits,
      level: level === 'exclude' ? 'regular' : level,
      countsForGpa: level !== 'exclude',
      gradeLevel: p.gradeLevel,
    };
  });
  const all = [...past, ...(g.includeCurrentTerm ? current : [])];
  const of = (mode: GpaMode) => gpaDetail(all, mode, { scale }).gpa;
  return { unweighted: of('unweighted'), weighted: of(g.mode === 'uc' ? 'uc' : 'weighted'), primary: g.mode };
}

/** Everything the widgets need, read from the stores at `now`. */
export function collectInputs(now = new Date()): WidgetInputs {
  const grades = useGrades.getState();
  const s = useSettings.getState();
  let today: ScheduleEntry[] = [];
  try {
    today = scheduleSource(now);
  } catch {
    today = [];
  }
  return {
    now,
    classes: grades.classes,
    assignments: grades.assignments,
    prefs: s.classes,
    palette: paletteColors(s.palette),
    gradeDisplay: s.gradeDisplay,
    pointsFor: (letter) => gradePoints(letter, buildScale(s.gpa)),
    decimals: s.decimals,
    // Privacy lock on means grades stay off the Home and Lock Screen too.
    blur: s.blurInWidgets || s.privacyLock,
    accent: s.accent,
    fetchedAt: grades.fetchedAt,
    gpa: computeGpa(),
    today,
  };
}

/** Pushes fresh props to every widget and moves a running countdown on. Safe to call often. */
export async function updateWidgets(now = new Date()): Promise<void> {
  const inputs = collectInputs(now);
  // The grade store starts empty on each launch until the first load or refresh. Don't blank the
  // widgets in that gap; sign-out calls clearWidgets() instead.
  if (inputs.fetchedAt) {
    try {
      publish.publishWidgets({
        grades: buildGrades(inputs),
        nextTimeline: buildNextClassTimeline(inputs),
        gpa: buildGpa(inputs),
        recent: buildRecent(inputs),
      });
    } catch (e) {
      if (__DEV__) console.warn('[widgets] update failed', e);
    }
  } else {
    // The schedule widget doesn't depend on grades being loaded.
    try {
      publish.publishSchedule(buildNextClassTimeline(inputs));
    } catch (e) {
      if (__DEV__) console.warn('[widgets] schedule update failed', e);
    }
  }
  try {
    await publish.syncCountdown(buildCountdown(inputs), buildCountdownDay(inputs));
    if (countdownAuto() && !publish.countdownRunning()) {
      // The student turned the countdown on: start today's during school hours. iOS only allows
      // starting a Live Activity from the foreground; Android can start it from a background refresh.
      const c = buildCountdown(inputs);
      const canStart = Platform.OS === 'android' || AppState.currentState === 'active';
      if (c && canStart) await publish.startCountdown(c, buildCountdownDay(inputs));
    }
  } catch (e) {
    if (__DEV__) console.warn('[widgets] countdown update failed', e);
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleUpdate() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    void updateWidgets();
  }, 500);
}

let started = false;

/** Starts listening to the stores. Called once from index.ts; returns a function that stops it. */
export function startWidgetSync(): () => void {
  if (started || Platform.OS === 'web') return () => {};
  started = true;
  const unsubs = [
    useGrades.subscribe((s, prev) => {
      if (s.classes !== prev.classes || s.assignments !== prev.assignments || s.fetchedAt !== prev.fetchedAt) scheduleUpdate();
    }),
    useSettings.subscribe((s, prev) => {
      if (
        s.classes !== prev.classes ||
        s.accent !== prev.accent ||
        s.gradeDisplay !== prev.gradeDisplay ||
        s.decimals !== prev.decimals ||
        s.blurInWidgets !== prev.blurInWidgets ||
        s.privacyLock !== prev.privacyLock ||
        s.gpa !== prev.gpa ||
        s.dayTypes !== prev.dayTypes
      ) {
        scheduleUpdate();
      }
    }),
  ];
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') scheduleUpdate();
  });
  scheduleUpdate();
  return () => {
    unsubs.forEach((u) => u());
    appState.remove();
    started = false;
  };
}

// ---------- class countdown on/off ----------

const AUTO_KEY = 'open-grades-widgets.countdown-auto';

function kv(): { getItemSync(k: string): string | null; setItemSync(k: string, v: string): void } | null {
  if (Platform.OS === 'web') return null;
  try {
    return require('expo-sqlite/kv-store').default;
  } catch {
    return null;
  }
}

/** True when the student wants the countdown started automatically on school days. */
export function countdownAuto(): boolean {
  return kv()?.getItemSync(AUTO_KEY) === '1';
}

/**
 * Starts today's class countdown (iOS Live Activity, Android Live Update) and keeps it on for
 * later school days. Resolves to false when there's no class left today or notifications are off.
 * Must be called while the app is open (iOS only allows starting a Live Activity from the foreground).
 */
export async function startClassCountdown(): Promise<boolean> {
  kv()?.setItemSync(AUTO_KEY, '1');
  if (Platform.OS === 'android') {
    const Notifications = await import('expo-notifications');
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      const asked = await Notifications.requestPermissionsAsync();
      if (!asked.granted) return false;
    }
  }
  const inputs = collectInputs();
  const c = buildCountdown(inputs);
  if (!c) return false;
  return publish.startCountdown(c, buildCountdownDay(inputs));
}

/** Ends today's countdown and stops starting new ones. */
export async function stopClassCountdown(): Promise<void> {
  kv()?.setItemSync(AUTO_KEY, '0');
  await publish.stopCountdown();
}

export function isClassCountdownRunning(): boolean {
  return publish.countdownRunning();
}

/** Wipes grades from every widget and ends the countdown. Call on sign-out / delete data. */
export async function clearWidgets(): Promise<void> {
  kv()?.setItemSync(AUTO_KEY, '0');
  try {
    publish.clearWidgets();
    await publish.stopCountdown();
  } catch (e) {
    if (__DEV__) console.warn('[widgets] clear failed', e);
  }
}
