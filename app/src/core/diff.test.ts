import { describe, expect, it } from 'vitest';
import type { Assignment, SchoolClass, Snapshot } from './types';
import { diffSnapshots } from './diff';

const cls = (id: string, percent?: number): SchoolClass => ({ id, termId: 'F', name: id, percent });
const asg = (id: string, points: number | null): Assignment => ({
  id, classId: 'c1', name: id, category: 'HW', points, maxPoints: 10, gradingComplete: points != null,
});
const snap = (classes: SchoolClass[], assignments: Assignment[]): Snapshot => ({ fetchedAt: '', terms: [], classes, assignments });

describe('diffSnapshots', () => {
  it('reports nothing on the first sync', () => {
    expect(diffSnapshots(null, snap([cls('c1', 90)], [asg('a', 5)]))).toEqual([]);
  });

  it('finds class grade changes, new scores, changed scores and new assignments', () => {
    const before = snap([cls('c1', 90), cls('c2', 80)], [asg('a', null), asg('b', 7)]);
    const after = snap([cls('c1', 91.5), cls('c2', 80)], [asg('a', 9), asg('b', 8), asg('c', null)]);
    expect(diffSnapshots(before, after)).toEqual([
      { classId: 'c1', kind: 'class-grade-changed', before: 90, after: 91.5 },
      { classId: 'c1', kind: 'new-score', assignmentId: 'a', before: null, after: 9 },
      { classId: 'c1', kind: 'score-changed', assignmentId: 'b', before: 7, after: 8 },
      { classId: 'c1', kind: 'assignment-added', assignmentId: 'c', after: null },
    ]);
  });

  it('ignores assignments of classes that had no details before', () => {
    expect(diffSnapshots(snap([cls('c1', 90)], []), snap([cls('c1', 90)], [asg('a', 5)]))).toEqual([]);
  });
});
