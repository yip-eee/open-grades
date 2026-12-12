// Class grade maths: points-based and category-weighted percents, what-if edits,
// and "what do I need" solving. Everything here is a pure function: same input, same output.
import type { Assignment, Category } from '../types';

export interface CalcOptions {
  /** Score a missing assignment with no points as 0 (what most teachers do). Default true. */
  missingAsZero?: boolean;
}

/** One category's numbers, for the category breakdown on the class screen. */
export interface CategoryResult {
  name: string;
  weight: number | null; // as the teacher set it (may not add up to 100)
  earned: number;
  possible: number;
  percent: number | null; // null when nothing in it is graded yet
  /** Share of the class grade right now, 0-100, after rescaling for empty categories. */
  effectiveWeight: number;
  assignmentCount: number; // graded assignments that counted
}

export interface ClassGrade {
  percent: number | null; // null when nothing is graded yet
  weighted: boolean;
  earned: number; // total points (only meaningful for points-based classes)
  possible: number;
  categories: CategoryResult[];
}

/** A what-if edit. An id that isn't in the class adds a hypothetical assignment. */
export type WhatIfChange = Partial<Assignment> & { id: string; remove?: boolean };

/** Points an assignment adds to the earned and possible totals, or null when it doesn't count. */
export function scoreOf(a: Assignment, opts: CalcOptions = {}): { earned: number; possible: number } | null {
  if (a.excused) return null;
  const max = a.maxPoints ?? 0;
  if (a.points == null) {
    if (a.missing && (opts.missingAsZero ?? true) && max > 0 && !a.extraCredit) return { earned: 0, possible: max };
    return null; // not graded yet
  }
  if (a.extraCredit) return { earned: a.points, possible: 0 };
  if (a.maxPoints == null) return null;
  if (max === 0) return a.points > 0 ? { earned: a.points, possible: 0 } : null; // 0-point extra credit
  return { earned: a.points, possible: max };
}

const key = (name: string) => name.trim().toLowerCase();

/** True when the class grade comes from category weights rather than total points. */
export function isWeighted(categories: Category[] | undefined): boolean {
  return (categories ?? []).some((c) => c.weight != null && c.weight > 0);
}

/** Full breakdown: class percent plus every category's numbers. */
export function classGrade(
  assignments: Assignment[],
  categories: Category[] = [],
  opts: CalcOptions = {},
): ClassGrade {
  const weighted = isWeighted(categories);

  // Total up each category. Categories that only show up on assignments are added too.
  const totals = new Map<string, CategoryResult>();
  const ensure = (name: string, weight: number | null) => {
    const k = key(name);
    let r = totals.get(k);
    if (!r) {
      r = { name, weight, earned: 0, possible: 0, percent: null, effectiveWeight: 0, assignmentCount: 0 };
      totals.set(k, r);
    }
    return r;
  };
  for (const c of categories) ensure(c.name, c.weight);

  let earned = 0;
  let possible = 0;
  for (const a of assignments) {
    const s = scoreOf(a, opts);
    if (!s) continue;
    const r = ensure(a.category, null);
    r.earned += s.earned;
    r.possible += s.possible;
    r.assignmentCount += 1;
    earned += s.earned;
    possible += s.possible;
  }

  const results = [...totals.values()];
  for (const r of results) r.percent = r.possible > 0 ? (r.earned / r.possible) * 100 : null;

  let percent: number | null;
  if (weighted) {
    // Only categories with graded work count; their weights are scaled up to fill 100%.
    // This also fixes weights that don't add up to 100.
    const counted = results.filter((r) => r.weight != null && r.weight > 0 && r.percent != null);
    const used = counted.reduce((sum, r) => sum + (r.weight ?? 0), 0);
    for (const r of counted) r.effectiveWeight = ((r.weight ?? 0) / used) * 100;
    percent = used > 0 ? counted.reduce((sum, r) => sum + (r.percent ?? 0) * (r.effectiveWeight / 100), 0) : null;
  } else {
    percent = possible > 0 ? (earned / possible) * 100 : null;
    for (const r of results) r.effectiveWeight = possible > 0 ? (r.possible / possible) * 100 : 0;
  }

  return { percent, weighted, earned, possible, categories: results };
}

/** Current class percent (can go over 100 with extra credit). null when nothing is graded. */
export function classPercent(assignments: Assignment[], categories: Category[] = [], opts: CalcOptions = {}) {
  return classGrade(assignments, categories, opts).percent;
}

/** Percent earned in one category, or null when nothing in it is graded. */
export function categoryPercent(assignments: Assignment[], category: string, opts: CalcOptions = {}) {
  return classGrade(assignments.filter((a) => key(a.category) === key(category)), [], opts).percent;
}

/** Applies what-if edits: changes assignments by id, removes ones marked remove, adds new ones. */
export function applyChanges(assignments: Assignment[], changes: WhatIfChange[]): Assignment[] {
  const byId = new Map(changes.map((c) => [c.id, c]));
  const out: Assignment[] = [];
  for (const a of assignments) {
    const c = byId.get(a.id);
    if (!c) out.push(a);
    else if (!c.remove) out.push(stripRemove({ ...a, ...c }));
  }
  const known = new Set(assignments.map((a) => a.id));
  for (const c of changes) {
    if (known.has(c.id) || c.remove) continue;
    out.push(
      stripRemove({
        classId: assignments[0]?.classId ?? '',
        name: 'What-if assignment',
        category: '',
        points: null,
        maxPoints: null,
        gradingComplete: true,
        ...c,
      }),
    );
  }
  return out;
}

function stripRemove(a: Assignment & { remove?: boolean }): Assignment {
  const { remove: _ignored, ...rest } = a;
  return rest;
}

/** Class percent with what-if edits applied. */
export function whatIf(
  assignments: Assignment[],
  categories: Category[] = [],
  changes: WhatIfChange[],
  opts: CalcOptions = {},
): number | null {
  return classPercent(applyChanges(assignments, changes), categories, opts);
}

/** How many percentage points one assignment moves the class grade (positive = it helps). */
export function assignmentImpact(
  assignments: Assignment[],
  categories: Category[] = [],
  id: string,
  opts: CalcOptions = {},
): number | null {
  const withIt = classPercent(assignments, categories, opts);
  const without = whatIf(assignments, categories, [{ id, remove: true }], opts);
  if (withIt == null) return null;
  return withIt - (without ?? withIt);
}

export interface ScoreNeeded {
  points: number; // points needed on the new assignment (0 when already there)
  percent: number; // the same as a percent of its max points; over 100 means extra credit needed
  achievable: boolean; // false when it would take more than full marks
  ifZero: number; // class percent with a 0 on it
  ifPerfect: number; // class percent with full marks on it
}

/**
 * "What do I need on the next test?" Score needed on a new assignment to bring the
 * class to targetPercent. null when the assignment can't move the grade at all.
 */
export function scoreNeeded(
  assignments: Assignment[],
  categories: Category[] = [],
  next: { category: string; maxPoints: number },
  targetPercent: number,
  opts: CalcOptions = {},
): ScoreNeeded | null {
  if (!(next.maxPoints > 0)) return null;
  const at = (points: number) =>
    whatIf(assignments, categories, [{ id: '__needed__', category: next.category, points, maxPoints: next.maxPoints }], opts);
  const ifZero = at(0);
  const ifPerfect = at(next.maxPoints);
  if (ifZero == null || ifPerfect == null) return null;

  // The class percent is a straight line in the new score, so two points give the answer.
  if (ifZero >= targetPercent) return { points: 0, percent: 0, achievable: true, ifZero, ifPerfect };
  if (ifPerfect <= ifZero) return null;
  const points = ((targetPercent - ifZero) / (ifPerfect - ifZero)) * next.maxPoints;
  return { points, percent: (points / next.maxPoints) * 100, achievable: points <= next.maxPoints + 1e-9, ifZero, ifPerfect };
}

/** Old name kept for callers: points needed, or null if out of reach. */
export function minimumScoreNeeded(
  assignments: Assignment[],
  categories: Category[],
  next: { category: string; maxPoints: number },
  targetPercent: number,
): number | null {
  const r = scoreNeeded(assignments, categories, next, targetPercent);
  return r && r.achievable ? r.points : null;
}

/**
 * Final exam calculator for when the final is a fixed share of the semester grade:
 * "I have 88%, the final is 20%, what do I need for 90%?" Returns the percent needed on the final
 * (can be below 0 = guaranteed, or above 100 = out of reach). null when finalWeight isn't 1-100.
 */
export function finalExamNeeded(currentPercent: number, targetPercent: number, finalWeight: number): number | null {
  if (!(finalWeight > 0 && finalWeight <= 100)) return null;
  const w = finalWeight / 100;
  return (targetPercent - currentPercent * (1 - w)) / w;
}

/** Semester grade after a final exam score, when the final is a fixed share of the grade. */
export function gradeAfterFinal(currentPercent: number, finalPercent: number, finalWeight: number): number {
  const w = Math.min(Math.max(finalWeight, 0), 100) / 100;
  return currentPercent * (1 - w) + finalPercent * w;
}
