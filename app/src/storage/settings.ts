// User customization, saved on the phone (expo-sqlite key-value store; localStorage on web).
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { kv } from './kv';
import type { CourseLevel, GpaMode } from '@/core/grades';
import type { DashboardLayout, PaletteId } from '@/theme/palettes';

export type ThemeMode = 'system' | 'light' | 'dark' | 'black';
export type GradeDisplay = 'letter' | 'percent' | 'both' | 'points'; // points = 4.0-scale grade points

export interface ClassPrefs {
  nickname?: string;
  color?: string;
  icon?: string;
  hidden?: boolean;
  order?: number;
  notify?: boolean;
}

export interface AlertRules {
  enabled: boolean;
  onlyBelowPercent?: number; // alert only if the class drops below this
  minChangePercent?: number; // ignore changes smaller than this
  quietHours?: { start: string; end: string }; // "22:00" to "07:00"
  attendance?: boolean; // alert about new absences and tardies (default on)
}

/** How one course counts on the GPA screen. 'auto' guesses from the course name. */
export type GpaLevelChoice = CourseLevel | 'auto' | 'exclude';

export interface GpaCourseOverride {
  letter?: string; // a mock grade ("what if I got a B?")
  credits?: number;
  level?: GpaLevelChoice;
}

/** A course from an earlier term, typed in by the student (the portal transcript isn't parsed yet). */
export interface PastCourse {
  id: string;
  name: string;
  term: string; // "9th Grade Fall"
  letter: string;
  credits: number;
  level: GpaLevelChoice;
  gradeLevel?: number;
}

export interface GpaSettings {
  mode: GpaMode;
  includeCurrentTerm: boolean;
  plusMinus: boolean; // A- = 3.7 instead of 4
  /** Grade points per base letter. Users can edit these on the scale screen. */
  points: Record<'A' | 'B' | 'C' | 'D' | 'F', number>;
  defaultCredits: number;
  courses: Record<string, GpaCourseOverride>; // by class id
  pastCourses: PastCourse[];
}

export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface PlannerEvent {
  id: string;
  title: string;
  allDay: boolean;
  start: string; // ISO date-time
  end: string;
  repeat: Repeat;
}

/** The project's own nudge server (it only stores push tokens). People can point the app at their own in Settings. */
export const DEFAULT_NUDGE_SERVER_URL = 'https://open-grades-nudge.open-grades.workers.dev';

export interface Settings {
  theme: ThemeMode;
  accent: string; // hex
  layout: DashboardLayout; // how the Grades tab draws classes
  palette: PaletteId; // automatic class colours (a class's own colour wins)
  gradeColors: boolean; // colour letters by grade (A green … F red) where they sit on a plain background
  gradeDisplay: GradeDisplay;
  decimals: 0 | 1 | 2;
  privacyLock: boolean; // Face ID / fingerprint to open
  blurInWidgets: boolean;
  density: 'compact' | 'comfortable';
  classes: Record<string, ClassPrefs>;
  alerts: AlertRules;
  nudgeServer: { enabled: boolean; url?: string };
  gpa: GpaSettings;
  events: PlannerEvent[];
  dayTypes: Record<string, string>; // "2026-12-14" -> bell schedule id picked with "Change"
  firstDayOfSchool: string; // for "Day 83/180"
  schoolDays: number;
  seen: Record<string, number>; // class id -> percent when last opened, for the "updated" dot
  seenAssignments: Record<string, Record<string, string>>; // class id -> assignment id -> score when last opened
  alertsAsked: boolean; // the "turn on alerts" step after first sign-in has been shown
  todoSync: boolean; // keep the to-do list the same on every device (sync/todo-sync.ts)
}

export const defaultGpa: GpaSettings = {
  mode: 'unweighted',
  includeCurrentTerm: true,
  plusMinus: false,
  points: { A: 4, B: 3, C: 2, D: 1, F: 0 },
  defaultCredits: 5,
  courses: {},
  pastCourses: [],
};

export const defaultSettings: Settings = {
  theme: 'system',
  accent: '#0039A6',
  layout: 'timetable',
  palette: 'transit',
  gradeColors: false,
  gradeDisplay: 'both',
  decimals: 0,
  privacyLock: false,
  blurInWidgets: false,
  density: 'comfortable',
  classes: {},
  alerts: { enabled: true, attendance: true },
  nudgeServer: { enabled: true, url: DEFAULT_NUDGE_SERVER_URL }, // only the push token is sent
  gpa: defaultGpa,
  events: [],
  dayTypes: {},
  firstDayOfSchool: '2026-08-12',
  schoolDays: 180,
  seen: {},
  seenAssignments: {},
  alertsAsked: false,
  todoSync: true,
};

interface SettingsStore extends Settings {
  update(patch: Partial<Settings>): void;
  setClassPrefs(classId: string, patch: Partial<ClassPrefs>): void;
  setGpa(patch: Partial<GpaSettings>): void;
  setGpaCourse(classId: string, patch: GpaCourseOverride | null): void;
  addEvent(e: PlannerEvent): void;
  removeEvent(id: string): void;
  markSeen(classId: string, percent: number | undefined): void;
  markAssignmentsSeen(classId: string, scores: Record<string, string>): void;
  resetAppearance(): void;
  resetAll(): void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...defaultSettings,
      update: (patch) => set(patch),
      setClassPrefs: (classId, patch) =>
        set((s) => ({ classes: { ...s.classes, [classId]: { ...s.classes[classId], ...patch } } })),
      setGpa: (patch) => set((s) => ({ gpa: { ...s.gpa, ...patch } })),
      setGpaCourse: (classId, patch) =>
        set((s) => {
          const courses = { ...s.gpa.courses };
          if (patch == null) delete courses[classId];
          else courses[classId] = { ...courses[classId], ...patch };
          return { gpa: { ...s.gpa, courses } };
        }),
      addEvent: (e) => set((s) => ({ events: [...s.events.filter((x) => x.id !== e.id), e] })),
      removeEvent: (id) => set((s) => ({ events: s.events.filter((x) => x.id !== id) })),
      markSeen: (classId, percent) =>
        set((s) => (percent == null || s.seen[classId] === percent ? s : { seen: { ...s.seen, [classId]: percent } })),
      markAssignmentsSeen: (classId, scores) => set((s) => ({ seenAssignments: { ...s.seenAssignments, [classId]: scores } })),
      resetAppearance: () =>
        set((s) => ({
          theme: defaultSettings.theme,
          accent: defaultSettings.accent,
          layout: defaultSettings.layout,
          palette: defaultSettings.palette,
          gradeColors: defaultSettings.gradeColors,
          decimals: defaultSettings.decimals,
          gradeDisplay: defaultSettings.gradeDisplay,
          density: defaultSettings.density,
          // keep hidden/notify, drop colours and nicknames
          classes: Object.fromEntries(Object.entries(s.classes).map(([id, p]) => [id, { hidden: p.hidden, notify: p.notify }])),
        })),
      resetAll: () => set({ ...defaultSettings }),
    }),
    {
      name: 'open-grades-settings',
      version: 3,
      storage: createJSONStorage(() => kv),
      // v2: the nudge server became on by default (Nitish, Dec 13 2026). Turn it on once for
      // settings saved before that; after this, the person's own choice in Settings sticks.
      // v3: layouts and palettes. Anyone updating gets the new Timetable look; their own class colours stay.
      migrate: (saved, version) => {
        const s = { ...defaultSettings, ...((saved ?? {}) as Partial<Settings>) };
        if (version < 2) s.nudgeServer = { enabled: true, url: s.nudgeServer?.url?.trim() || DEFAULT_NUDGE_SERVER_URL };
        if (version < 3) {
          s.layout = 'timetable';
          s.palette = 'transit';
          if (!s.accent || s.accent === '#0F766E') s.accent = defaultSettings.accent;
        }
        return s as SettingsStore;
      },
    },
  ),
);

/** The nudge server to use, or null when it is turned off. Settings saved before the default existed have no URL. */
export function nudgeServerUrl(n: Settings['nudgeServer']): string | null {
  if (!n.enabled) return null;
  return n.url?.trim() || DEFAULT_NUDGE_SERVER_URL;
}
