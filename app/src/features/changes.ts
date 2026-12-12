// "New" markers: which assignments are new or rescored since you last opened the class.
import { useMemo } from 'react';
import type { Assignment, SchoolClass } from '@/core/types';
import { useGrades } from '@/state/grades';
import { useSettings } from '@/storage/settings';

export const scoreKey = (a: Assignment) => `${a.points ?? ''}/${a.maxPoints ?? ''}`;

export function scoreMap(assignments: Assignment[]): Record<string, string> {
  return Object.fromEntries(assignments.map((a) => [a.id, scoreKey(a)]));
}

/** Ids that are new or have a different score than last time. Empty the first time a class is seen. */
export function newAssignmentIds(assignments: Assignment[], seen: Record<string, string> | undefined): Set<string> {
  if (!seen) return new Set();
  return new Set(assignments.filter((a) => seen[a.id] !== scoreKey(a)).map((a) => a.id));
}

/** Number of new or changed assignments per class, for the dashboard. */
export function useNewCounts(): Record<string, number> {
  const assignments = useGrades((s) => s.assignments);
  const seen = useSettings((s) => s.seenAssignments);
  return useMemo(
    () => Object.fromEntries(Object.entries(assignments).map(([id, list]) => [id, newAssignmentIds(list, seen[id]).size])),
    [assignments, seen],
  );
}

/** Missing assignments across every class, newest first. */
export function useMissing(): (Assignment & { cls?: SchoolClass })[] {
  const assignments = useGrades((s) => s.assignments);
  const classes = useGrades((s) => s.classes);
  return useMemo(
    () =>
      Object.values(assignments)
        .flat()
        .filter((a) => a.missing && !a.excused)
        .map((a) => ({ ...a, cls: classes.find((c) => c.id === a.classId) }))
        .sort((a, b) => (b.dueDate ?? '').localeCompare(a.dueDate ?? '')),
    [assignments, classes],
  );
}

export function timeAgo(iso: string | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** Teacher email, once the portal data has it (SchoolClass.teacherEmail). */
export function teacherEmail(c: SchoolClass | undefined): string {
  return ((c as { teacherEmail?: string } | undefined)?.teacherEmail ?? '').trim();
}

export function mailto(to: string, subject: string, body = ''): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;
}
