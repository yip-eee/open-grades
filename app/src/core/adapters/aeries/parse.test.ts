import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classPercent } from '../../grades/calc';
import fixture from './__fixtures__/class-summary.json';
import { parseClassSummary, parseGradebookDetails, termCodeOf } from './parse';

// Aeries cuts percents to 2 decimals instead of rounding.
const cut2 = (n: number | null) => (n == null ? null : Math.floor(n * 100) / 100);
const html = (name: string) => readFileSync(path.join(__dirname, '__fixtures__', name), 'utf8');

describe('aeries parsers', () => {
  it('parseClassSummary maps every field from a real fixture', () => {
    const classes = parseClassSummary(fixture, 'F');
    expect(classes).toHaveLength(7);

    const first = classes[0];
    expect(first.id).toBe('808-0563-32');
    expect(first.termId).toBe('F');
    expect(first.percent).toBe(95.4);
    expect(first.letter).toBe('A+');
    expect(first.period).toBe('0');
    expect(first.room).toBe('W 10');
    expect(first.missingCount).toBe(0);
    expect(first.trend).toBe('same');
    expect(first.lastUpdated).toBe('Dec 11');
    expect(first.gradebookId).toMatch(/^\d+$/);
    expect(first.name.length).toBeGreaterThan(0);
    expect(first.teacher?.length).toBeGreaterThan(0);

    // Extra credit can push a class over 100%.
    expect(classes[4].percent).toBe(142);
    expect(classes[4].trend).toBe('up');

    // IDs must be unique so the app can tell classes apart.
    expect(new Set(classes.map((c) => c.id)).size).toBe(7);
  });

  it('parseClassSummary turns blank grades into undefined', () => {
    const row = { ...(fixture as Record<string, unknown>[])[0], Percent: '', CurrentMark: ' ', Trend: '' };
    const [c] = parseClassSummary([row], 'F');
    expect(c.percent).toBeUndefined();
    expect(c.letter).toBeUndefined();
    expect(c.trend).toBeUndefined();
  });

  it('parseClassSummary rejects anything that is not an array', () => {
    expect(() => parseClassSummary({}, 'F')).toThrow();
  });

  it('termCodeOf reads the term from the gradebook link', () => {
    expect(termCodeOf(fixture)).toBe('F');
    expect(termCodeOf([])).toBeUndefined();
  });

  it('parseGradebookDetails reads points-based classes', () => {
    const { assignments, categories } = parseGradebookDetails(html('gradebook-points.html'), 'c1');
    expect(categories).toEqual([
      { name: 'Formative Assessment', weight: null, points: 58, maxPoints: 60 },
      { name: 'Summative Assessment', weight: null, points: 190.5, maxPoints: 200 },
    ]);
    // 5 assignments: the hidden phone cards are skipped
    expect(assignments).toHaveLength(5);
    expect(assignments[0]).toEqual({
      id: '1', classId: 'c1', name: '8/10/2026', category: 'Formative Assessment',
      points: 20, maxPoints: 20, dueDate: '2026-08-10', gradedDate: '2026-08-10', gradingComplete: true,
    });
    expect(assignments[2].comment).toBe('Comment');
    expect(assignments[3].points).toBe(190.5);
    // Not graded yet: blank score, grading not complete
    expect(assignments[4]).toMatchObject({ id: '5', points: null, maxPoints: 200, gradingComplete: false, gradedDate: undefined });
    // Our maths agrees with the portal's total
    expect(cut2(classPercent(assignments, categories))).toBe(95.57);
  });

  it('parseGradebookDetails reads assignments and weighted categories', () => {
    const { assignments, categories } = parseGradebookDetails(html('gradebook-weighted.html'), 'c2');
    expect(categories.map((c) => [c.name, c.weight])).toEqual([
      ['Examen', 30], ['Prueba', 25], ['Participación/Tarea/TDC', 25], ['Proyecto', 20],
    ]);
    expect(assignments).toHaveLength(7);
    expect(assignments[6]).toMatchObject({ id: '29', points: null, maxPoints: 0, category: 'Participación/Tarea/TDC' });
    expect(cut2(classPercent(assignments, categories))).toBe(97.25);
  });

  it('parseGradebookDetails handles extra credit, excused scores and empty categories', () => {
    const { assignments, categories } = parseGradebookDetails(html('gradebook-extras.html'), 'c3');
    const byId = Object.fromEntries(assignments.map((a) => [a.id, a]));
    expect(byId['11']).toMatchObject({ points: 2, maxPoints: 0, extraCredit: true });
    expect(byId['16']).toMatchObject({ points: null, maxPoints: 0, excused: true });
    expect(byId['18']).toMatchObject({ points: 3.5, maxPoints: 0, extraCredit: true });
    expect(byId['62']).toMatchObject({ points: null, maxPoints: 45, gradingComplete: false });
    expect(byId['1'].excused).toBeUndefined();
    expect(categories.find((c) => c.name === 'FINAL EXAM')).toEqual({ name: 'FINAL EXAM', weight: 10, points: 0, maxPoints: 0 });
    // Empty FINAL EXAM is left out and the other weights scale up, like the portal does
    expect(cut2(classPercent(assignments, categories))).toBe(134.07);
  });

  it('parseGradebookDetails reports a page without the gradebook table', () => {
    expect(() => parseGradebookDetails('<html><body>Session expired</body></html>', 'c')).toThrow('aeries.gradebook.no-table');
  });
});
