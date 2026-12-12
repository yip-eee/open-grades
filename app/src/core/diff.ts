import type { GradeChange, Snapshot } from './types';

/** Compares two snapshots and lists what changed, for notifications and change markers. */
export function diffSnapshots(before: Snapshot | null, after: Snapshot): GradeChange[] {
  if (!before) return []; // first sync: everything is new, nothing to alert about
  const changes: GradeChange[] = [];

  const oldClasses = new Map(before.classes.map((c) => [c.id, c]));
  for (const c of after.classes) {
    const old = oldClasses.get(c.id);
    if (!old) continue;
    const a = old.percent ?? null;
    const b = c.percent ?? null;
    if (a !== b && !(a != null && b != null && Math.abs(a - b) < 0.005)) {
      changes.push({ classId: c.id, kind: 'class-grade-changed', before: a, after: b });
    }
  }

  const key = (classId: string, id: string) => `${classId}\u0000${id}`;
  const oldAssignments = new Map(before.assignments.map((x) => [key(x.classId, x.id), x]));
  // Only compare assignments of classes we had details for, so a failed fetch doesn't look like new work.
  const classesWithDetails = new Set(before.assignments.map((x) => x.classId));
  for (const x of after.assignments) {
    if (!classesWithDetails.has(x.classId)) continue;
    const old = oldAssignments.get(key(x.classId, x.id));
    if (!old) {
      changes.push({ classId: x.classId, kind: 'assignment-added', assignmentId: x.id, after: x.points });
      continue;
    }
    if (old.points == null && x.points != null) {
      changes.push({ classId: x.classId, kind: 'new-score', assignmentId: x.id, before: null, after: x.points });
    } else if (old.points != null && x.points != null && old.points !== x.points) {
      changes.push({ classId: x.classId, kind: 'score-changed', assignmentId: x.id, before: old.points, after: x.points });
    }
  }
  return changes;
}
