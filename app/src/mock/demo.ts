// Made-up demo data so every screen can be tried before the Aeries parser is wired up.
// Nothing here is real student data.
import type { Assignment, Category, ScheduleEntry, SchoolClass } from '@/core/types';
import { useGrades } from '@/state/grades';
import { useAttendance } from '@/features/attendance';

interface DemoClass {
  cls: SchoolClass;
  categories: Category[];
  plan: { category: string; name: string; max: number }[];
}

const TEACHERS = ['Ms. Alvarez', 'Mr. Okafor', 'Dr. Lindqvist', 'Ms. Tanaka', 'Mr. Brennan', 'Mrs. Haddad'];

function cat(name: string, weight: number | null): Category {
  return { name, weight, points: 0, maxPoints: 0 };
}

const CLASSES: DemoClass[] = [
  {
    cls: { id: 'demo-calc', termId: 'F', name: 'AP-Calculus BC', period: '1', room: 'W 10' },
    categories: [cat('Tests', 70), cat('Quizzes', 20), cat('Homework', 10)],
    plan: [
      { category: 'Homework', name: 'HW 2.1 Limits', max: 10 },
      { category: 'Quizzes', name: 'Quiz: Continuity', max: 20 },
      { category: 'Homework', name: 'HW 2.4 Derivatives', max: 10 },
      { category: 'Tests', name: 'Unit 1 Test', max: 100 },
      { category: 'Homework', name: 'HW 3.2 Chain Rule', max: 10 },
      { category: 'Quizzes', name: 'Quiz: Implicit Differentiation', max: 20 },
      { category: 'Tests', name: 'Unit 2 Test', max: 100 },
      { category: 'Homework', name: 'HW 4.1 Related Rates', max: 10 },
      { category: 'Quizzes', name: 'Quiz: Optimization', max: 20 },
      { category: 'Tests', name: 'Unit 3 Test', max: 100 },
    ],
  },
  {
    cls: { id: 'demo-span', termId: 'F', name: 'Spanish 2 Fall', period: '2', room: 'B 4' },
    categories: [cat('Assessments', 50), cat('Classwork', 30), cat('Participation', 20)],
    plan: [
      { category: 'Participation', name: 'Week 1 participation', max: 10 },
      { category: 'Classwork', name: 'Vocab worksheet 1', max: 15 },
      { category: 'Assessments', name: 'Oral presentation', max: 50 },
      { category: 'Classwork', name: 'Reading: La familia', max: 15 },
      { category: 'Assessments', name: 'Chapter 2 exam', max: 100 },
      { category: 'Participation', name: 'Week 8 participation', max: 10 },
      { category: 'Classwork', name: 'Preterite practice', max: 15 },
      { category: 'Assessments', name: 'Chapter 3 exam', max: 100 },
    ],
  },
  {
    cls: { id: 'demo-chem', termId: 'F', name: 'Chemistry-H', period: '3', room: 'S 12' },
    categories: [],
    plan: [
      { category: 'Labs', name: 'Lab: Density', max: 25 },
      { category: 'Homework', name: 'Stoichiometry set', max: 20 },
      { category: 'Tests', name: 'Atomic structure test', max: 80 },
      { category: 'Labs', name: 'Lab: Flame tests', max: 25 },
      { category: 'Homework', name: 'Bonding set', max: 20 },
      { category: 'Tests', name: 'Bonding test', max: 80 },
      { category: 'Labs', name: 'Lab: Titration', max: 25 },
    ],
  },
  {
    cls: { id: 'demo-cs', termId: 'F', name: 'AP-Comp Sci A', period: '4', room: 'C 2' },
    categories: [cat('Projects', 40), cat('Tests', 40), cat('Practice', 20)],
    plan: [
      { category: 'Practice', name: 'CodingBat warmups', max: 10 },
      { category: 'Projects', name: 'Project 1: Magpie', max: 50 },
      { category: 'Tests', name: 'Unit 1-2 Test', max: 40 },
      { category: 'Practice', name: 'Array drills', max: 10 },
      { category: 'Projects', name: 'Project 2: Picture Lab', max: 50 },
      { category: 'Tests', name: 'Unit 3-4 Test', max: 40 },
    ],
  },
  {
    cls: { id: 'demo-eng', termId: 'F', name: 'English 10', period: '5', room: 'E 7' },
    categories: [cat('Essays', 50), cat('Reading checks', 25), cat('Classwork', 25)],
    plan: [
      { category: 'Classwork', name: 'Annotation practice', max: 10 },
      { category: 'Reading checks', name: 'Ch. 1-5 check', max: 20 },
      { category: 'Essays', name: 'Narrative essay', max: 100 },
      { category: 'Reading checks', name: 'Ch. 6-10 check', max: 20 },
      { category: 'Classwork', name: 'Socratic seminar prep', max: 10 },
      { category: 'Essays', name: 'Argument essay', max: 100 },
    ],
  },
  {
    cls: { id: 'demo-hist', termId: 'F', name: 'World History', period: '6', room: 'H 3' },
    categories: [],
    plan: [
      { category: 'Homework', name: 'Map activity', max: 20 },
      { category: 'Quizzes', name: 'Renaissance quiz', max: 30 },
      { category: 'Projects', name: 'Revolutions poster', max: 60 },
      { category: 'Homework', name: 'Primary source analysis', max: 20 },
      { category: 'Quizzes', name: 'Industrialization quiz', max: 30 },
    ],
  },
];

// Small deterministic random numbers so the demo looks the same every time.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Builds demo classes and assignments relative to today, so "Upcoming" always has items. */
export function buildDemo(today = new Date()) {
  const rand = seeded(42);
  const classes: SchoolClass[] = [];
  const details: Record<string, { assignments: Assignment[]; categories: Category[] }> = {};
  const skill = [0.95, 0.93, 0.96, 0.97, 0.88, 0.84];

  CLASSES.forEach((dc, ci) => {
    const assignments: Assignment[] = [];
    const n = dc.plan.length;
    dc.plan.forEach((p, i) => {
      // spread over the last ~16 weeks, newest last
      const due = new Date(today);
      due.setDate(due.getDate() - Math.round(((n - i) / n) * 110) + 1);
      const ratio = Math.min(1.05, Math.max(0.55, skill[ci] + (rand() - 0.5) * 0.18));
      const missing = ci === 5 && i === 3;
      assignments.push({
        id: `${dc.cls.id}-a${i}`,
        classId: dc.cls.id,
        name: p.name,
        category: p.category,
        points: missing ? 0 : Math.round(p.max * ratio * 2) / 2,
        maxPoints: p.max,
        dueDate: isoDate(due),
        gradedDate: isoDate(due),
        gradingComplete: true,
        missing,
        comment: i === 1 ? 'Nice work, check your units next time.' : undefined,
      });
    });
    // one upcoming, ungraded assignment per class in the next two weeks
    const next = new Date(today);
    next.setDate(next.getDate() + 2 + ci * 2);
    const first = dc.plan[dc.plan.length - 1];
    assignments.push({
      id: `${dc.cls.id}-next`,
      classId: dc.cls.id,
      name: ci % 2 ? 'Semester final' : `${first.category === 'Tests' ? 'Unit test' : 'Project'} (upcoming)`,
      category: first.category,
      points: null,
      maxPoints: first.max,
      dueDate: isoDate(next),
      gradingComplete: false,
    });

    const categories = dc.categories.length
      ? dc.categories
      : [...new Set(dc.plan.map((p) => p.category))].map((c) => cat(c, null));

    // class percent the way the portal would show it
    let percent: number | undefined;
    const weighted = categories.some((c) => c.weight);
    if (weighted) {
      let tot = 0;
      let w = 0;
      for (const c of categories) {
        const g = assignments.filter((a) => a.category === c.name && a.points != null);
        const e = g.reduce((s, a) => s + (a.points ?? 0), 0);
        const m = g.reduce((s, a) => s + (a.maxPoints ?? 0), 0);
        if (m > 0 && c.weight) {
          tot += (e / m) * 100 * c.weight;
          w += c.weight;
        }
      }
      percent = w ? tot / w : undefined;
    } else {
      const g = assignments.filter((a) => a.points != null);
      const e = g.reduce((s, a) => s + (a.points ?? 0), 0);
      const m = g.reduce((s, a) => s + (a.maxPoints ?? 0), 0);
      percent = m ? (e / m) * 100 : undefined;
    }
    const letter = percent == null ? undefined : percent >= 97 ? 'A+' : percent >= 93 ? 'A' : percent >= 90 ? 'A-' : percent >= 87 ? 'B+' : percent >= 83 ? 'B' : percent >= 80 ? 'B-' : percent >= 77 ? 'C+' : 'C';

    classes.push({
      ...dc.cls,
      teacher: TEACHERS[ci],
      percent: percent == null ? undefined : Math.round(percent * 10) / 10,
      letter,
      missingCount: assignments.filter((a) => a.missing).length,
      trend: ci === 4 ? 'down' : ci === 0 ? 'up' : 'same',
      lastUpdated: today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      weighted,
      categories,
    });
    details[dc.cls.id] = { assignments, categories };
  });
  return { classes, details };
}

/** Demo bell schedules. Real ones will come from the portal or the school's website. */
export const DEMO_BELL_SCHEDULES: Record<string, { name: string; periods: Omit<ScheduleEntry, 'name' | 'classId' | 'room'>[] }> = {
  regular: {
    name: 'Regular',
    periods: [
      { period: '1', start: '07:27', end: '08:24' },
      { period: '2', start: '08:30', end: '09:27' },
      { period: '3', start: '09:33', end: '10:30' },
      { period: '4', start: '10:46', end: '11:43' },
      { period: '5', start: '12:23', end: '13:20' },
      { period: '6', start: '13:26', end: '14:23' },
    ],
  },
  late: {
    name: 'Late Start',
    periods: [
      { period: '1', start: '09:00', end: '09:45' },
      { period: '2', start: '09:51', end: '10:36' },
      { period: '3', start: '10:42', end: '11:27' },
      { period: '4', start: '11:33', end: '12:18' },
      { period: '5', start: '12:58', end: '13:43' },
      { period: '6', start: '13:49', end: '14:34' },
    ],
  },
  minimum: {
    name: 'Minimum Day',
    periods: [
      { period: '1', start: '07:27', end: '08:05' },
      { period: '2', start: '08:11', end: '08:49' },
      { period: '3', start: '08:55', end: '09:33' },
      { period: '4', start: '09:45', end: '10:23' },
      { period: '5', start: '10:29', end: '11:07' },
      { period: '6', start: '11:13', end: '11:51' },
    ],
  },
};

/** Default schedule type for a weekday (0 = Sunday). Weekends have none. */
export function defaultDayType(day: number): string | null {
  if (day === 0 || day === 6) return null;
  return day === 4 ? 'late' : 'regular';
}

export function loadDemoData() {
  const { classes, details } = buildDemo();
  const store = useGrades.getState();
  store.setClasses(classes);
  for (const [id, d] of Object.entries(details)) store.setDetails(id, d);
  const day = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return isoDate(d);
  };
  useAttendance.getState().setRecords([
    { date: day(9), period: '1', kind: 'tardy', code: 'T', description: 'Tardy' },
    { date: day(23), kind: 'excused', code: 'X', description: 'Excused absence (all day)' },
  ]);
}
