import type { Assignment, Category } from '../types';

/** Current class percent from assignments, honoring category weights when present. */
export function classPercent(_assignments: Assignment[], _categories: Category[]): number | null {
  throw new Error('TODO: classPercent');
}

/** Class percent if the hypothetical scores were applied (what-if / mock assignments). */
export function whatIf(
  _assignments: Assignment[],
  _categories: Category[],
  _changes: Array<Partial<Assignment> & { id: string }>,
): number | null {
  throw new Error('TODO: whatIf');
}

/** Minimum score on a (new) assignment needed to reach targetPercent. null if impossible. */
export function minimumScoreNeeded(
  _assignments: Assignment[],
  _categories: Category[],
  _assignment: { category: string; maxPoints: number },
  _targetPercent: number,
): number | null {
  throw new Error('TODO: minimumScoreNeeded');
}
