import type { PortalData } from './adapters/aeries';
import { mergeAttendance } from './attendance';
import type { Snapshot } from './types';

/**
 * Turns one refresh into a snapshot. A class whose gradebook failed to load keeps its previous
 * assignments, so a portal hiccup never looks like assignments were deleted.
 */
export function buildSnapshot(data: PortalData, previous: Snapshot | null, fetchedAt = new Date().toISOString()): Snapshot {
  const failed = new Set(data.failedClassIds);
  const classes = data.classes.map((c) => {
    const d = data.details[c.id];
    if (d) return { ...c, categories: d.categories, weighted: d.categories.some((k) => k.weight != null && k.weight > 0) };
    const old = previous?.classes.find((p) => p.id === c.id);
    return old?.categories ? { ...c, categories: old.categories, weighted: old.weighted } : c;
  });
  const assignments = data.classes.flatMap((c) => {
    if (data.details[c.id]) return data.details[c.id].assignments;
    if (failed.has(c.id)) return previous?.assignments.filter((a) => a.classId === c.id) ?? [];
    return [];
  });
  const attendance = mergeAttendance(previous?.attendance ?? [], data.attendance.records, data.attendance.dates);
  const attendanceTotals = data.attendance.totals ?? previous?.attendanceTotals;
  return { fetchedAt, terms: data.terms, classes, assignments, attendance, ...(attendanceTotals ? { attendanceTotals } : {}) };
}
