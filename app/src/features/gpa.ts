// Glue between the GPA screen's settings and the GPA maths in core/grades.
import { useMemo } from 'react';
import { courseLevel, defaultScale, gpaDetail, gradePoints, type CourseLevel, type GpaCourse, type GpaMode, type GradeScale } from '@/core/grades';
import { useSettings, type GpaLevelChoice, type GpaSettings } from '@/storage/settings';
import { useDisplayClasses } from '@/components/grades/colors';

/** The grade scale the user set up: their points per letter, with or without +/-. */
export function buildScale(g: GpaSettings): GradeScale {
  const points: Record<string, number> = {};
  for (const letter of Object.keys(defaultScale.cutoffs)) {
    const base = g.points[letter[0] as keyof GpaSettings['points']] ?? 0;
    const sign = letter[1];
    const adj = !g.plusMinus || letter === 'A+' || letter[0] === 'F' ? 0 : sign === '+' ? 0.3 : sign === '-' ? -0.3 : 0;
    points[letter] = Math.max(0, +(base + adj).toFixed(2));
  }
  return { cutoffs: defaultScale.cutoffs, points };
}

export function resolveLevel(choice: GpaLevelChoice | undefined, name: string): CourseLevel | 'exclude' {
  if (!choice || choice === 'auto') return courseLevel(name);
  return choice;
}

export const LEVEL_LABELS: Record<GpaLevelChoice, string> = {
  auto: 'Automatic',
  regular: 'Regular',
  honors: 'Honors / Advanced',
  ap: 'AP',
  ib: 'IB',
  exclude: 'Exclude from GPA',
};

export interface GpaRow {
  key: string; // class id, or past course id
  classId?: string;
  pastId?: string;
  name: string;
  letter: string;
  realLetter?: string;
  credits: number;
  level: CourseLevel | 'exclude';
  choice: GpaLevelChoice;
  points: number | null; // grade points this course earns in the current mode
  mocked: boolean;
}

/** Points one course earns, shown on its row (the UC cap on honors bumps is left to the total). */
function rowPoints(letter: string, level: CourseLevel | 'exclude', mode: GpaMode, scale: GradeScale): number | null {
  if (level === 'exclude') return null;
  const base = gradePoints(letter, scale);
  if (base == null) return null;
  const bump = mode !== 'unweighted' && level !== 'regular' && base >= 2 ? 1 : 0;
  return base + bump;
}

export function useGpa() {
  const g = useSettings((s) => s.gpa);
  const classes = useDisplayClasses();
  return useMemo(() => {
    const scale = buildScale(g);
    const current: GpaRow[] = classes
      .filter((c) => c.letter || c.percent != null)
      .map((c) => {
        const o = g.courses[c.id] ?? {};
        const level = resolveLevel(o.level, c.name);
        const letter = o.letter ?? c.letter ?? '';
        return {
          key: c.id,
          classId: c.id,
          name: c.title,
          letter,
          realLetter: c.letter,
          credits: o.credits ?? g.defaultCredits,
          level,
          choice: o.level ?? 'auto',
          points: rowPoints(letter, level, g.mode, scale),
          mocked: o.letter != null && o.letter !== c.letter,
        };
      });
    const past: Record<string, GpaRow[]> = {};
    for (const p of g.pastCourses) {
      const level = resolveLevel(p.level, p.name);
      (past[p.term] ??= []).push({
        key: p.id,
        pastId: p.id,
        name: p.name,
        letter: p.letter,
        credits: p.credits,
        level,
        choice: p.level,
        points: rowPoints(p.letter, level, g.mode, scale),
        mocked: false,
      });
    }
    const toCourse = (r: GpaRow, gradeLevel?: number): GpaCourse => ({
      name: r.name,
      letter: r.letter,
      credits: r.credits,
      level: r.level === 'exclude' ? 'regular' : r.level,
      countsForGpa: r.level !== 'exclude',
      gradeLevel,
    });
    const pastCourses = g.pastCourses.map((p) => toCourse(Object.values(past).flat().find((r) => r.pastId === p.id)!, p.gradeLevel));
    const all = [...pastCourses, ...(g.includeCurrentTerm ? current.map((r) => toCourse(r)) : [])];
    return {
      settings: g,
      scale,
      current,
      past,
      currentGpa: gpaDetail(current.map((r) => toCourse(r)), g.mode, { scale }).gpa,
      pastGpa: (rows: GpaRow[]) => gpaDetail(rows.map((r) => toCourse(r)), g.mode, { scale }).gpa,
      total: gpaDetail(all, g.mode, { scale }),
    };
  }, [g, classes]);
}
