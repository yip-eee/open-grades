// Letter grades: percent cutoffs with + and -, and the grade points each letter is worth.

export interface GradeScale {
  /** Lowest percent for each letter, e.g. { A: 93, 'A-': 90, ... }. */
  cutoffs: Record<string, number>;
  /** Grade points for each letter, e.g. { A: 4, 'A-': 3.7 }. Letters left out don't count toward GPA. */
  points: Record<string, number>;
}

const CUTOFFS = {
  'A+': 97, A: 93, 'A-': 90,
  'B+': 87, B: 83, 'B-': 80,
  'C+': 77, C: 73, 'C-': 70,
  'D+': 67, D: 63, 'D-': 60,
  F: 0,
};

/** Common US high school scale. Plus and minus don't change grade points (Aeries and Gradekit default). */
export const defaultScale: GradeScale = {
  cutoffs: CUTOFFS,
  points: {
    'A+': 4, A: 4, 'A-': 4,
    'B+': 3, B: 3, 'B-': 3,
    'C+': 2, C: 2, 'C-': 2,
    'D+': 1, D: 1, 'D-': 1,
    F: 0,
  },
};

/** Same cutoffs, but plus and minus change grade points (A- = 3.7, B+ = 3.3, ...). */
export const plusMinusScale: GradeScale = {
  cutoffs: CUTOFFS,
  points: {
    'A+': 4, A: 4, 'A-': 3.7,
    'B+': 3.3, B: 3, 'B-': 2.7,
    'C+': 2.3, C: 2, 'C-': 1.7,
    'D+': 1.3, D: 1, 'D-': 0.7,
    F: 0,
  },
};

/** Simple 90/80/70/60 scale with no plus or minus. */
export const simpleScale: GradeScale = {
  cutoffs: { A: 90, B: 80, C: 70, D: 60, F: 0 },
  points: { A: 4, B: 3, C: 2, D: 1, F: 0 },
};

export interface LetterOptions {
  /** Round the percent to this many decimals first (0 means 89.5 rounds up to 90 = A-). Default: no rounding. */
  decimals?: number;
}

/** Letters from best to worst. */
export function lettersByCutoff(scale: GradeScale = defaultScale): { letter: string; cutoff: number }[] {
  return Object.entries(scale.cutoffs)
    .map(([letter, cutoff]) => ({ letter, cutoff }))
    .sort((a, b) => b.cutoff - a.cutoff);
}

function prepare(percent: number, opts: LetterOptions): number {
  if (opts.decimals == null) return percent;
  const f = 10 ** opts.decimals;
  return Math.round(percent * f + 1e-9) / f;
}

/** Letter for a percent, e.g. 91.2 -> "A-". Works over 100 and below 0. null for no grade. */
export function letterFor(
  percent: number | null | undefined,
  scale: GradeScale = defaultScale,
  opts: LetterOptions = {},
): string | null {
  if (percent == null || !Number.isFinite(percent)) return null;
  const p = prepare(percent, opts) + 1e-9; // tiny nudge so 89.99999999 from float maths still reads as 90
  const list = lettersByCutoff(scale);
  for (const { letter, cutoff } of list) if (p >= cutoff) return letter;
  return list[list.length - 1]?.letter ?? null;
}

/** Lowest percent that earns a letter, or null if the scale doesn't have it. */
export function cutoffFor(letter: string, scale: GradeScale = defaultScale): number | null {
  return scale.cutoffs[letter.trim().toUpperCase()] ?? null;
}

/** The next letter up and how far away it is: { letter: 'A', cutoff: 93, pointsAway: 1.6 }. null at the top. */
export function nextLetterUp(
  percent: number,
  scale: GradeScale = defaultScale,
): { letter: string; cutoff: number; pointsAway: number } | null {
  const above = lettersByCutoff(scale)
    .filter((l) => l.cutoff > percent + 1e-9)
    .sort((a, b) => a.cutoff - b.cutoff)[0];
  return above ? { ...above, pointsAway: above.cutoff - percent } : null;
}

/** Grade points for a letter on this scale ("A-" -> 4 on the default scale). null for P, I, blank and so on. */
export function gradePoints(letter: string | null | undefined, scale: GradeScale = defaultScale): number | null {
  if (!letter) return null;
  return scale.points[letter.trim().toUpperCase()] ?? null;
}
