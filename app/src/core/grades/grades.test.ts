import { describe, expect, it } from 'vitest';
import type { Assignment, Category, SchoolClass } from '../types';
import {
  applyChanges, assignmentImpact, categoryPercent, classGrade, classPercent, finalExamNeeded,
  gradeAfterFinal, minimumScoreNeeded, scoreNeeded, whatIf,
} from './calc';
import { courseLevel, coursesFromClasses, gpa, gpaByTerm, isHonorsCourse, type GpaCourse } from './gpa';
import { cutoffFor, gradePoints, letterFor, nextLetterUp, plusMinusScale, simpleScale } from './letters';

const a = (
  id: string, category: string, points: number | null, maxPoints: number | null, extra: Partial<Assignment> = {},
): Assignment => ({ id, classId: 'c', name: id, category, points, maxPoints, gradingComplete: true, ...extra });

const cat = (name: string, weight: number | null): Category => ({ name, weight, points: 0, maxPoints: 0 });

const pointsBased = [cat('HW', null), cat('Test', null)];
const weighted = [cat('HW', 30), cat('Test', 70), cat('Final', 20)];
const work = [a('1', 'HW', 18, 20), a('2', 'HW', 10, 10), a('3', 'Test', 80, 100), a('4', 'Test', null, 100)];

describe('class percent', () => {
  it('points-based: total earned / total possible, skipping ungraded', () => {
    expect(classPercent(work, pointsBased)).toBeCloseTo((108 / 130) * 100);
  });

  it('weighted: empty Final is skipped and HW/Test scale to fill 100', () => {
    expect(categoryPercent(work, 'HW')).toBeCloseTo(93.333, 2);
    expect(classPercent(work, weighted)).toBeCloseTo(93.333 * 0.3 + 80 * 0.7, 2);
  });

  it('weights that do not add to 100 are rescaled', () => {
    const odd = [cat('HW', 15), cat('Test', 35)]; // adds to 50, same ratio as 30/70
    expect(classPercent(work, odd)).toBeCloseTo(classPercent(work, weighted)!, 6);
    const r = classGrade(work, odd);
    expect(r.categories.find((c) => c.name === 'HW')!.effectiveWeight).toBeCloseTo(30);
  });

  it('nothing graded gives null, and no categories at all still works', () => {
    expect(classPercent([a('x', 'HW', null, 10)], pointsBased)).toBeNull();
    expect(classPercent([], [])).toBeNull();
    expect(classPercent(work)).toBeCloseTo((108 / 130) * 100);
  });

  it('excused assignments count for nothing', () => {
    expect(classPercent([...work, a('e', 'Test', 0, 100, { excused: true })], pointsBased)).toBeCloseTo((108 / 130) * 100);
  });

  it('missing with no score counts as 0 unless turned off', () => {
    const m = [...work, a('m', 'HW', null, 20, { missing: true })];
    expect(classPercent(m, pointsBased)).toBeCloseTo((108 / 150) * 100);
    expect(classPercent(m, pointsBased, { missingAsZero: false })).toBeCloseTo((108 / 130) * 100);
  });

  it('extra credit adds points only, and can push past 100', () => {
    const ec = [a('1', 'HW', 10, 10), a('ec', 'HW', 5, 0), a('ec2', 'HW', 3, 10, { extraCredit: true })];
    expect(classPercent(ec, pointsBased)).toBeCloseTo(180);
    expect(letterFor(180)).toBe('A+');
  });

  it('a 0/0 assignment is ignored', () => {
    expect(classPercent([a('1', 'HW', 9, 10), a('z', 'HW', 0, 0)])).toBeCloseTo(90);
  });

  it('category names match without caring about case or spaces', () => {
    expect(classPercent([a('1', ' hw ', 10, 10), a('2', 'TEST', 50, 100)], weighted)).toBeCloseTo(100 * 0.3 + 50 * 0.7);
  });

  it('breakdown lists categories that only appear on assignments', () => {
    const r = classGrade([...work, a('q', 'Quiz', 5, 10)], pointsBased);
    expect(r.categories.map((c) => c.name)).toEqual(['HW', 'Test', 'Quiz']);
    expect(r.weighted).toBe(false);
  });
});

describe('what-if', () => {
  it('edits, adds and removes assignments', () => {
    expect(whatIf(work, pointsBased, [{ id: '3', points: 100 }])).toBeCloseTo((128 / 130) * 100);
    expect(whatIf(work, pointsBased, [{ id: 'mock', category: 'Test', points: 50, maxPoints: 50 }])).toBeCloseTo((158 / 180) * 100);
    expect(whatIf(work, pointsBased, [{ id: '3', remove: true }])).toBeCloseTo((28 / 30) * 100);
    expect(whatIf(work, pointsBased, [{ id: '4', points: 90 }])).toBeCloseTo((198 / 230) * 100);
  });

  it('does not change the original list', () => {
    const copy = JSON.parse(JSON.stringify(work));
    applyChanges(work, [{ id: '3', points: 0 }, { id: 'new', points: 1, maxPoints: 1 }]);
    expect(work).toEqual(copy);
  });

  it('a hypothetical score in an empty weighted category brings that category in', () => {
    expect(whatIf(work, weighted, [{ id: 'f', category: 'Final', points: 100, maxPoints: 100 }])).toBeCloseTo(
      (93.333 * 30 + 80 * 70 + 100 * 20) / 120, 2,
    );
  });

  it('assignmentImpact shows how much one score helps or hurts', () => {
    expect(assignmentImpact(work, pointsBased, '3')).toBeCloseTo((108 / 130) * 100 - (28 / 30) * 100);
  });
});

describe('what do I need', () => {
  it('solves the score for a target and reports when it is out of reach', () => {
    const r = scoreNeeded(work, pointsBased, { category: 'Test', maxPoints: 100 }, 85)!;
    expect(r.achievable).toBe(true);
    expect(whatIf(work, pointsBased, [{ id: 'n', category: 'Test', points: r.points, maxPoints: 100 }])).toBeCloseTo(85);

    const hard = scoreNeeded(work, pointsBased, { category: 'Test', maxPoints: 10 }, 99)!;
    expect(hard.achievable).toBe(false);
    expect(hard.percent).toBeGreaterThan(100);
    expect(minimumScoreNeeded(work, pointsBased, { category: 'Test', maxPoints: 10 }, 99)).toBeNull();
    expect(minimumScoreNeeded(work, pointsBased, { category: 'Test', maxPoints: 100 }, 10)).toBe(0);
  });

  it('works for weighted classes, including an empty Final category', () => {
    const r = scoreNeeded(work, weighted, { category: 'Final', maxPoints: 100 }, 85)!;
    expect(whatIf(work, weighted, [{ id: 'n', category: 'Final', points: r.points, maxPoints: 100 }])).toBeCloseTo(85);
  });

  it('returns null when the assignment cannot move the grade', () => {
    expect(scoreNeeded(work, weighted, { category: 'Unweighted', maxPoints: 100 }, 95)).toBeNull();
    expect(scoreNeeded(work, pointsBased, { category: 'Test', maxPoints: 0 }, 95)).toBeNull();
  });

  it('final exam calculator with a fixed final weight', () => {
    expect(finalExamNeeded(88, 90, 20)).toBeCloseTo(98);
    expect(finalExamNeeded(95, 90, 20)).toBeCloseTo(70);
    expect(finalExamNeeded(95, 70, 20)).toBeLessThan(0); // safe even with a 0
    expect(finalExamNeeded(88, 90, 0)).toBeNull();
    expect(gradeAfterFinal(88, 98, 20)).toBeCloseTo(90);
  });
});

describe('letters', () => {
  it('maps percents to letters with plus and minus', () => {
    expect(letterFor(95.4)).toBe('A');
    expect(letterFor(97)).toBe('A+');
    expect(letterFor(90)).toBe('A-');
    expect(letterFor(89.99)).toBe('B+');
    expect(letterFor(12)).toBe('F');
    expect(letterFor(-5)).toBe('F');
    expect(letterFor(null)).toBeNull();
    expect(letterFor(NaN)).toBeNull();
  });

  it('optional rounding and other scales', () => {
    expect(letterFor(89.5, undefined, { decimals: 0 })).toBe('A-');
    expect(letterFor(89.4, undefined, { decimals: 0 })).toBe('B+');
    expect(letterFor(85, simpleScale)).toBe('B');
    expect(gradePoints('A-', plusMinusScale)).toBe(3.7);
    expect(gradePoints('a-')).toBe(4);
    expect(gradePoints('P')).toBeNull();
  });

  it('cutoffs and distance to the next letter', () => {
    expect(cutoffFor('B+')).toBe(87);
    expect(cutoffFor('Z')).toBeNull();
    const next = nextLetterUp(91.4)!;
    expect(next.letter).toBe('A');
    expect(next.pointsAway).toBeCloseTo(1.6);
    expect(nextLetterUp(99)).toBeNull();
  });
});

describe('gpa', () => {
  it('detects AP, IB and honors from names', () => {
    expect(courseLevel('AP-Calculus BC')).toBe('ap');
    expect(courseLevel('IB Biology HL')).toBe('ib');
    expect(courseLevel('Chemistry-H')).toBe('honors');
    expect(courseLevel('English 10 Honors')).toBe('honors');
    expect(courseLevel('US History (H)')).toBe('honors');
    expect(isHonorsCourse('Spanish 2 Fall')).toBe(false);
    expect(isHonorsCourse('Health')).toBe(false);
    expect(isHonorsCourse('Apparel Design')).toBe(false);
  });

  const courses: GpaCourse[] = [
    { name: 'AP Calc', letter: 'A', credits: 5, level: 'ap' },
    { name: 'English', letter: 'B+', credits: 5 },
  ];

  it('unweighted, weighted and plus/minus', () => {
    expect(gpa(courses, 'unweighted')).toBe(3.5);
    expect(gpa(courses, 'weighted')).toBe(4);
    expect(gpa(courses, 'unweighted', plusMinusScale)).toBeCloseTo(3.65);
    expect(gpa([], 'weighted')).toBeNull();
  });

  it('honors bump size is configurable and skips D and F', () => {
    const h: GpaCourse[] = [{ name: 'Chem H', letter: 'B', credits: 5, honors: true }];
    expect(gpa(h, 'weighted')).toBe(4);
    expect(gpa(h, 'weighted', { bumps: { honors: 0.5 } })).toBe(3.5);
    expect(gpa([{ name: 'AP', letter: 'D', credits: 5, level: 'ap' }], 'weighted')).toBe(1);
  });

  it('skips pass/fail, zero-credit and excluded classes, and weights by credits', () => {
    const list: GpaCourse[] = [
      { name: 'A', letter: 'A', credits: 10 },
      { name: 'C', letter: 'C', credits: 5 },
      { name: 'PE', letter: 'P', credits: 5 },
      { name: 'TA', letter: 'F', credits: 5, countsForGpa: false },
      { name: 'Zero', letter: 'F', credits: 0 },
    ];
    expect(gpa(list, 'unweighted')).toBeCloseTo((4 * 10 + 2 * 5) / 15);
  });

  it('UC GPA: 10th and 11th only, 8 bumps max, 4 from 10th', () => {
    const ap = (grade: number): GpaCourse => ({ name: 'AP', letter: 'A', credits: 5, level: 'ap', gradeLevel: grade });
    expect(gpa([ap(9), { name: 'x', letter: 'B', credits: 5, gradeLevel: 10 }], 'uc')).toBe(3);
    const tenth = Array.from({ length: 6 }, () => ap(10)); // only 4 get the bump
    expect(gpa(tenth, 'uc')).toBeCloseTo((4 * 5 + 2 * 4) / 6);
    const many = Array.from({ length: 10 }, () => ap(11)); // only 8 get the bump
    expect(gpa(many, 'uc')).toBeCloseTo((8 * 5 + 2 * 4) / 10);
  });

  it('per term and cumulative (cumulative is by credits, not an average of terms)', () => {
    const list: GpaCourse[] = [
      { name: 'a', letter: 'A', credits: 5, termId: 'F' },
      { name: 'b', letter: 'B', credits: 5, termId: 'F' },
      { name: 'c', letter: 'A', credits: 10, termId: 'S' },
    ];
    const r = gpaByTerm(list, 'unweighted');
    expect(r.byTerm.F!.gpa).toBe(3.5);
    expect(r.byTerm.S!.gpa).toBe(4);
    expect(r.cumulative.gpa).toBeCloseTo(15 / 4);
    expect(r.cumulative.credits).toBe(20);
  });

  it('builds GPA courses from portal classes', () => {
    const classes: SchoolClass[] = [
      { id: '1', termId: 'F', name: 'AP-Calculus BC', letter: 'A-', percent: 91 },
      { id: '2', termId: 'F', name: 'English 11', percent: 84 },
      { id: '3', termId: 'F', name: 'Study Hall' },
    ];
    const c = coursesFromClasses(classes);
    expect(c.map((x) => [x.letter, x.level])).toEqual([['A-', 'ap'], ['B', 'regular']]);
    expect(gpa(c, 'weighted')).toBe(4);
  });
});
