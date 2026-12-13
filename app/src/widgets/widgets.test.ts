import { describe, expect, it } from 'vitest';
import type { Assignment, ScheduleEntry, SchoolClass } from '@/core/types';
import {
  MASK,
  buildCountdown,
  buildCountdownDay,
  buildGpa,
  buildGrades,
  buildNextClassTimeline,
  buildRecent,
  clockLabel,
  legibleOnDark,
  rangeLabel,
  shortDate,
  type WidgetInputs,
} from './model';
import { classWindow, timeOn, toDayPeriods, transitions } from './schedule';

// A Monday, so weekday filters are easy to check.
const DAY = new Date(2026, 11, 14);
const at = (hhmm: string) => new Date(timeOn(DAY, hhmm));

const classes: SchoolClass[] = [
  { id: 'calc', termId: 'F', name: 'AP-Calculus BC', period: '1', room: 'W 10', letter: 'A-', percent: 91.44, trend: 'up', missingCount: 1 },
  { id: 'span', termId: 'F', name: 'Spanish 2', period: '2', room: 'B 4', letter: 'B+', percent: 88.2, trend: 'down' },
  { id: 'chem', termId: 'F', name: 'Chemistry H', period: '3', room: 'S 2' },
];

const today: ScheduleEntry[] = [
  { period: '1', classId: 'calc', name: 'AP-Calculus BC', room: 'W 10', start: '07:27', end: '08:24' },
  { period: '2', classId: 'span', name: 'Spanish 2', room: 'B 4', start: '08:30', end: '09:27' },
  { period: '3', classId: 'chem', name: 'Chemistry H', room: 'S 2', start: '09:33', end: '10:30' },
];

const assignment = (classId: string, id: string, points: number | null, max: number, graded: string, extra: Partial<Assignment> = {}): Assignment => ({
  id, classId, name: `${classId} ${id}`, category: 'HW', points, maxPoints: max, gradedDate: graded, gradingComplete: true, ...extra,
});

function inputs(over: Partial<WidgetInputs> = {}): WidgetInputs {
  return {
    now: at('08:00'),
    classes,
    assignments: {
      calc: [assignment('calc', 'a', 9, 10, '2026-12-10'), assignment('calc', 'b', null, 10, '2026-12-12')],
      span: [assignment('span', 'c', 18, 20, '2026-12-11'), assignment('span', 'd', 5, 5, '2026-12-13', { excused: true })],
    },
    prefs: { span: { nickname: 'Español', color: '#123456' } },
    gradeDisplay: 'both',
    decimals: 1,
    blur: false,
    accent: '#0F766E',
    fetchedAt: at('07:00').toISOString(),
    gpa: { unweighted: 3.5, weighted: 3.92, primary: 'unweighted' },
    today,
    ...over,
  };
}

describe('schedule', () => {
  it('turns entries into sorted absolute periods and drops other weekdays and bad times', () => {
    const periods = toDayPeriods(
      [
        today[1],
        today[0],
        { period: '7', name: 'Tues only', start: '15:00', end: '16:00', days: [2] },
        { period: '8', name: 'Broken', start: '9am', end: '10:00' },
        { period: '9', name: 'Backwards', start: '11:00', end: '10:00' },
      ],
      DAY,
    );
    expect(periods.map((p) => p.period)).toEqual(['1', '2']);
    expect(periods[0].start).toBe(at('07:27').getTime());
  });

  it('finds the current class, the passing period and the end of the day', () => {
    const periods = toDayPeriods(today, DAY);
    expect(classWindow(periods, at('07:00').getTime())).toMatchObject({ next: { period: '1' }, dayOver: false });
    expect(classWindow(periods, at('07:00').getTime()).passingSince).toBeUndefined();
    expect(classWindow(periods, at('08:00').getTime())).toMatchObject({ current: { period: '1' }, next: { period: '2' } });
    const passing = classWindow(periods, at('08:27').getTime());
    expect(passing.current).toBeUndefined();
    expect(passing.next?.period).toBe('2');
    expect(passing.passingSince).toBe(at('08:24').getTime());
    expect(classWindow(periods, at('08:24').getTime()).current).toBeUndefined(); // end is exclusive
    expect(classWindow(periods, at('11:00').getTime()).dayOver).toBe(true);
    expect(classWindow([], at('11:00').getTime()).dayOver).toBe(false);
  });

  it('lists every bell after a moment', () => {
    const periods = toDayPeriods(today, DAY);
    expect(transitions(periods, at('09:00').getTime()).map((t) => clockLabel(t))).toEqual(['9:27 AM', '9:33 AM', '10:30 AM']);
  });
});

describe('formatting', () => {
  it('formats clock times and ranges', () => {
    expect(clockLabel(at('00:05').getTime())).toBe('12:05 AM');
    expect(clockLabel(at('13:20').getTime())).toBe('1:20 PM');
    expect(rangeLabel(at('09:33').getTime(), at('10:30').getTime())).toBe('9:33 – 10:30 AM');
    expect(rangeLabel(at('11:43').getTime(), at('12:23').getTime())).toBe('11:43 AM – 12:23 PM');
    expect(shortDate('2026-12-11')).toBe('Dec 11');
    expect(shortDate(undefined)).toBe('');
  });

  it('lifts dark accents so they read on black, and leaves bright ones alone', () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const hex of ['#0F766E', '#2563EB', '#7C3AED', '#475569', '#000000']) {
      expect(lum(legibleOnDark(hex))).toBeGreaterThanOrEqual(0.3);
    }
    expect(legibleOnDark('#FACC15')).toBe('#FACC15');
    expect(legibleOnDark('not a color')).toBe('not a color');
  });
});

describe('grades widget', () => {
  it('uses nicknames, custom colours, display choice and deep links', () => {
    const g = buildGrades(inputs());
    expect(g.rows.map((r) => r.name)).toEqual(['AP-Calculus BC', 'Español', 'Chemistry H']);
    expect(g.rows[0]).toMatchObject({ grade: 'A- · 91.4%', letter: 'A-', trend: 'up', missing: 1, url: 'opengrades://class/calc' });
    expect(g.rows[1].color).toBe('#123456');
    expect(g.rows[2]).toMatchObject({ grade: '—', letter: '—', fraction: 0 });
    expect(g.updated).toBe('Updated 7:00 AM');
    expect(buildGrades(inputs({ gradeDisplay: 'letter' })).rows[0].grade).toBe('A-');
    expect(buildGrades(inputs({ gradeDisplay: 'percent', decimals: 0 })).rows[0].grade).toBe('91%');
    const pts = buildGrades(inputs({ gradeDisplay: 'points', pointsFor: (l) => (l === 'A-' ? 3.7 : l === 'B+' ? 3.3 : null) }));
    expect(pts.rows.map((r) => r.grade)).toEqual(['3.7 · A-', '3.3 · B+', '—']);
    expect(buildGrades(inputs({ gradeDisplay: 'points' })).rows[0].grade).toBe('A- · 91.4%'); // no scale: falls back
  });

  it('leaves hidden classes out and follows the custom order', () => {
    const g = buildGrades(inputs({ prefs: { calc: { hidden: true }, chem: { order: 0 }, span: { order: 1 } } }));
    expect(g.rows.map((r) => r.id)).toEqual(['chem', 'span']);
  });

  it('masks every grade when grades are hidden in widgets', () => {
    const g = buildGrades(inputs({ blur: true }));
    for (const r of g.rows) {
      expect(r.grade).toBe(MASK);
      expect(r.percent).toBe(MASK);
      expect(r.fraction).toBe(0);
      expect(r.missing).toBe(0);
      expect(r.trend).toBe('none');
    }
    // Colors are hex strings and can contain digits like '91' by chance.
    expect(JSON.stringify(g).replace(/#[0-9a-f]{6}/gi, '')).not.toContain('91');
  });

  it('url-encodes class ids', () => {
    const g = buildGrades(inputs({ classes: [{ id: '1/2 ?x', termId: 'F', name: 'X' }] }));
    expect(g.rows[0].url).toBe('opengrades://class/1%2F2%20%3Fx');
  });
});

describe('next class widget', () => {
  it('builds a timeline entry for now and every bell left today', () => {
    const t = buildNextClassTimeline(inputs({ now: at('08:00') }));
    expect(t.map((e) => clockLabel(e.date.getTime()))).toEqual(['8:00 AM', '8:24 AM', '8:30 AM', '9:27 AM', '9:33 AM', '10:30 AM']);
    expect(t[0].props).toMatchObject({ state: 'class', title: 'AP-Calculus BC', room: 'W 10', nextTitle: 'Español', nextTime: '8:30 AM' });
    expect(t[0].props.endMs).toBe(at('08:24').getTime());
    expect(t[1].props).toMatchObject({ state: 'passing', headline: 'Up next', title: 'Español' });
    expect(t[1].props.startMs).toBe(at('08:24').getTime());
    expect(t[1].props.endMs).toBe(at('08:30').getTime());
    expect(t[5].props).toMatchObject({ state: 'done', headline: 'Done for today' });
  });

  it('says so on days with no classes', () => {
    const t = buildNextClassTimeline(inputs({ today: [] }));
    expect(t).toHaveLength(1);
    expect(t[0].props.state).toBe('none');
  });

  it('counts down to the first bell before school', () => {
    const p = buildNextClassTimeline(inputs({ now: at('06:30') }))[0].props;
    expect(p).toMatchObject({ state: 'before', title: 'AP-Calculus BC' });
    expect(p.startMs).toBe(at('06:30').getTime());
  });
});

describe('gpa and recent widgets', () => {
  it('formats GPA and masks it when hidden', () => {
    expect(buildGpa(inputs())).toMatchObject({ primary: '3.50', unweighted: '3.50', weighted: '3.92', value: 3.5, max: 4, classes: 2 });
    expect(buildGpa(inputs({ gpa: { unweighted: null, weighted: 4.4, primary: 'weighted' } }))).toMatchObject({ primary: '4.40', unweighted: '—', max: 5 });
    expect(buildGpa(inputs({ blur: true }))).toMatchObject({ primary: MASK, value: 0 });
  });

  it('lists graded work newest first, skipping ungraded and excused', () => {
    const r = buildRecent(inputs());
    expect(r.items.map((i) => i.id)).toEqual(['span:c', 'calc:a']);
    expect(r.items[0]).toMatchObject({ className: 'Español', score: '18/20', percent: '90%', date: 'Dec 11', url: 'opengrades://class/span' });
    expect(buildRecent(inputs({ blur: true })).items[0]).toMatchObject({ score: MASK, percent: MASK });
    expect(buildRecent(inputs({ prefs: { span: { hidden: true } } })).items.map((i) => i.id)).toEqual(['calc:a']);
  });
});

describe('class countdown', () => {
  it('counts down the current class and names the next one', () => {
    const c = buildCountdown(inputs({ now: at('09:00') }))!;
    expect(c).toMatchObject({ mode: 'class', title: 'Español', period: '2', nextTitle: 'Chemistry H', nextLabel: '9:33 AM', dayIndex: 2, dayTotal: 3, endLabel: 'ends 9:27 AM' });
  });

  it('counts down the passing period to the next class', () => {
    const c = buildCountdown(inputs({ now: at('09:30') }))!;
    expect(c).toMatchObject({ mode: 'passing', title: 'Chemistry H', endLabel: 'starts 9:33 AM', nextTitle: '' });
    expect(c.startMs).toBe(at('09:27').getTime());
  });

  it('is null after school', () => {
    expect(buildCountdown(inputs({ now: at('15:00') }))).toBeNull();
    expect(buildCountdown(inputs({ today: [] }))).toBeNull();
  });

  it('hands Android the whole day with colours', () => {
    const d = buildCountdownDay(inputs());
    expect(d.segments.map((s) => s.title)).toEqual(['AP-Calculus BC', 'Español', 'Chemistry H']);
    expect(d.segments[1].color).toBe('#123456');
  });

  it('keeps the nickname and colour of a class hidden from the dashboard', () => {
    const d = buildCountdownDay(inputs({ prefs: { span: { nickname: 'Español', color: '#123456', hidden: true } } }));
    expect(d.segments[1]).toMatchObject({ title: 'Español', color: '#123456' });
  });

  it('uses the picked palette for classes without their own colour', () => {
    const d = buildCountdownDay(inputs({ palette: ['#111111', '#222222', '#333333'] }));
    expect(d.segments.map((s) => s.color)).toEqual(['#111111', '#123456', '#333333']);
  });
});
