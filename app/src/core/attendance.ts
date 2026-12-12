// Attendance: classifying portal codes and spotting new absences for alerts.
import type { AttendanceKind, AttendanceRecord } from './types';

/**
 * Districts choose their own codes. These defaults cover the common Aeries ones; anything unknown
 * is shown as "other" with its code, never hidden.
 */
const DEFAULT_CODES: Record<string, AttendanceKind> = {
  // From a real Aeries district's legend (Dec 2026). A district's own legend, when the attendance
  // page is read, replaces these (see kindFromAeriesType).
  A: 'absent', U: 'absent', // unverified, unexcused
  I: 'excused', O: 'excused', R: 'excused', S: 'excused', X: 'excused', // illness, out of town, religious, suspended, excused
  T: 'tardy', B: 'tardy', E: 'tardy', // tardy, truant tardy, excused tardy
  C: 'other', D: 'other', F: 'other', G: 'other', H: 'other', J: 'other', K: 'other', L: 'other',
  N: 'other', Q: 'other', V: 'other', Y: 'other', // "verified, not absent": office, field trip, activity, testing...
};

/** Maps the "Type" column of the Aeries code legend to our kinds. null = counts as present. */
export function kindFromAeriesType(type: string): AttendanceKind | null {
  const t = type.toLowerCase();
  if (t.includes('present')) return null;
  if (t.includes('tdy') || t.includes('tardy')) return 'tardy';
  if (t.includes('not abs')) return 'other';
  if (t.includes('excused abs') && !t.includes('unexcused')) return 'excused';
  if (t.includes('unexcused') || t.includes('unverified') || t.includes('truan')) return 'absent';
  return 'other';
}

const PRESENT = new Set(['', '-', '—', '.', 'P']);

/** Returns null for "present / nothing recorded". */
export function classifyCode(code: string, overrides: Record<string, AttendanceKind | null> = {}): AttendanceKind | null {
  const c = code.trim().toUpperCase();
  if (c in overrides) return overrides[c];
  if (PRESENT.has(c)) return null;
  return DEFAULT_CODES[c] ?? 'other';
}

const key = (r: AttendanceRecord) => `${r.date}|${r.classId ?? ''}|${r.period ?? ''}`;

/** Newer marks replace older ones for the same day and class; older days are kept. */
export function mergeAttendance(previous: AttendanceRecord[], latest: AttendanceRecord[], latestDates: string[]): AttendanceRecord[] {
  const covered = new Set(latestDates);
  const kept = previous.filter((r) => !covered.has(r.date)); // the portal re-sent these days: trust it
  const byKey = new Map<string, AttendanceRecord>();
  for (const r of [...kept, ...latest]) byKey.set(key(r), r);
  return [...byKey.values()].sort((a, b) => (a.date === b.date ? (a.period ?? '').localeCompare(b.period ?? '') : a.date < b.date ? 1 : -1));
}

/** Marks that are new since the last refresh and worth an alert (absent or tardy). */
export function newAttendanceAlerts(previous: AttendanceRecord[] | undefined, next: AttendanceRecord[]): AttendanceRecord[] {
  if (!previous) return []; // first sync: don't alert about old history
  const seen = new Set(previous.map((r) => `${key(r)}|${r.kind}`));
  return next.filter((r) => (r.kind === 'absent' || r.kind === 'tardy') && !seen.has(`${key(r)}|${r.kind}`));
}
