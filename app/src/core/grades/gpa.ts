// GPA: unweighted, weighted (honors / AP / IB bumps) and UC, per term and cumulative.
import type { SchoolClass } from '../types';
import { defaultScale, gradePoints, letterFor, type GradeScale } from './letters';

// Letter helpers used to live here; re-exported so older imports keep working.
export { defaultScale, plusMinusScale, simpleScale, letterFor, cutoffFor, nextLetterUp, gradePoints } from './letters';
export type { GradeScale } from './letters';

export type CourseLevel = 'regular' | 'honors' | 'ap' | 'ib';

export interface GpaCourse {
  name: string;
  letter: string; // "A-", "B", "P" ... letters not on the scale are skipped
  credits: number; // Aeries high schools usually use 5 per semester class
  level?: CourseLevel; // defaults from the old `honors` flag, then 'regular'
  honors?: boolean; // shortcut for level 'honors'
  countsForGpa?: boolean; // false for TA, PE waivers and so on
  termId?: string; // for per-term GPA
  gradeLevel?: number; // 9-12; UC GPA only uses 10 and 11
}

export type GpaMode = 'unweighted' | 'weighted' | 'uc';

export interface GpaOptions {
  scale?: GradeScale;
  /** Extra points per level in weighted mode. Default honors 1, AP 1, IB 1 (some schools use 0.5 for honors). */
  bumps?: Partial<Record<CourseLevel, number>>;
  /** Lowest grade points that still get the bump. Default: the scale's C- (2 on the default scale). */
  bumpFloor?: number;
}

export interface GpaResult {
  gpa: number | null; // null when no course counts
  credits: number;
  qualityPoints: number; // sum of grade points x credits
  courses: number; // courses that counted
}

const DEFAULT_BUMPS: Record<CourseLevel, number> = { regular: 0, honors: 1, ap: 1, ib: 1 };
const UC_MAX_BUMPS = 8; // semesters of honors credit UC allows in total
const UC_MAX_10TH_BUMPS = 4; // and no more than this many from 10th grade

/** Guesses the level from the course name: "AP-Calculus BC", "IB Bio", "Chemistry-H", "English 10 Honors". */
export function courseLevel(name: string): CourseLevel {
  const b = '(^|[\\s\\-(/])';
  const e = '([\\s\\-)/:]|$)';
  if (new RegExp(`${b}AP${e}`, 'i').test(name)) return 'ap';
  if (new RegExp(`${b}IB${e}`, 'i').test(name)) return 'ib';
  if (new RegExp(`${b}(H|Hon|Hnrs|Honors)${e}`, 'i').test(name)) return 'honors';
  return 'regular';
}

/** True for AP, IB and honors courses. */
export function isHonorsCourse(name: string): boolean {
  return courseLevel(name) !== 'regular';
}

function levelOf(c: GpaCourse): CourseLevel {
  return c.level ?? (c.honors ? 'honors' : 'regular');
}

/** GPA with the totals behind it. Cumulative GPA = pass every term's courses in at once. */
export function gpaDetail(courses: GpaCourse[], mode: GpaMode, opts: GpaOptions = {}): GpaResult {
  const scale = opts.scale ?? defaultScale;
  const bumps = { ...DEFAULT_BUMPS, ...opts.bumps };
  const floor = opts.bumpFloor ?? scale.points['C-'] ?? 2;

  let qualityPoints = 0;
  let credits = 0;
  let count = 0;
  let ucBumps = 0;
  let ucTenthBumps = 0;

  for (const c of courses) {
    if (c.countsForGpa === false || !(c.credits > 0)) continue;
    const base = gradePoints(c.letter, scale);
    if (base == null) continue; // "P", "I", "NM", blanks...
    if (mode === 'uc' && c.gradeLevel != null && (c.gradeLevel < 10 || c.gradeLevel > 11)) continue;

    let points = base;
    const level = levelOf(c);
    const earnsBump = level !== 'regular' && base >= floor;
    if (mode === 'weighted' && earnsBump) points += bumps[level];
    if (mode === 'uc' && earnsBump && ucBumps < UC_MAX_BUMPS) {
      const tenth = c.gradeLevel === 10;
      if (!tenth || ucTenthBumps < UC_MAX_10TH_BUMPS) {
        points += 1;
        ucBumps += 1;
        if (tenth) ucTenthBumps += 1;
      }
    }
    qualityPoints += points * c.credits;
    credits += c.credits;
    count += 1;
  }
  return { gpa: credits > 0 ? qualityPoints / credits : null, credits, qualityPoints, courses: count };
}

/** GPA as a number, or null when no course counts. */
export function gpa(courses: GpaCourse[], mode: GpaMode, scaleOrOpts: GradeScale | GpaOptions = {}): number | null {
  const opts: GpaOptions = 'cutoffs' in scaleOrOpts ? { scale: scaleOrOpts as GradeScale } : (scaleOrOpts as GpaOptions);
  return gpaDetail(courses, mode, opts).gpa;
}

/** GPA for each term plus cumulative, e.g. { byTerm: { F: {...}, S: {...} }, cumulative: {...} }. */
export function gpaByTerm(
  courses: GpaCourse[],
  mode: GpaMode,
  opts: GpaOptions = {},
): { byTerm: Record<string, GpaResult>; cumulative: GpaResult } {
  const groups = new Map<string, GpaCourse[]>();
  for (const c of courses) {
    const id = c.termId ?? '';
    groups.set(id, [...(groups.get(id) ?? []), c]);
  }
  const byTerm: Record<string, GpaResult> = {};
  for (const [id, list] of groups) byTerm[id] = gpaDetail(list, mode, opts);
  return { byTerm, cumulative: gpaDetail(courses, mode, opts) };
}

/**
 * Turns the classes from the portal into GPA courses. Uses the portal's letter when there is one,
 * otherwise the letter for the percent. Classes with no grade yet are left out.
 */
export function coursesFromClasses(
  classes: SchoolClass[],
  opts: { credits?: number; scale?: GradeScale; gradeLevel?: number } = {},
): GpaCourse[] {
  const out: GpaCourse[] = [];
  for (const cl of classes) {
    const letter = cl.letter?.trim() || letterFor(cl.percent, opts.scale ?? defaultScale);
    if (!letter) continue;
    out.push({
      name: cl.name,
      letter,
      credits: opts.credits ?? 5,
      level: courseLevel(cl.name),
      termId: cl.termId,
      gradeLevel: opts.gradeLevel,
    });
  }
  return out;
}
