import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAttendancePage } from './attendance';
import { ParseError } from '../../portal';
import type { SchoolClass } from '../../types';

const html = readFileSync(join(__dirname, '__fixtures__', 'attendance.html'), 'utf8');
const cls = (id: string, period: string) => ({ id, period }) as SchoolClass;

describe('parseAttendancePage', () => {
  const page = parseAttendancePage(html, { classes: [cls('math', '2'), cls('zero', '0')] });
  const on = (date: string) => page.records.filter((r) => r.date === date);

  it('reads the legend', () => {
    const u = page.codes.find((c) => c.code === 'U');
    expect(u?.kind).toBe('absent');
    expect(page.codes.find((c) => c.code === 'V')?.kind).toBe('other');
    expect(page.codes.find((c) => c.code === 'T')?.kind).toBe('tardy');
  });

  it('reads a period tardy and maps it to the class', () => {
    expect(on('2026-08-24')).toEqual([expect.objectContaining({ period: '0', kind: 'tardy', code: 'T', classId: 'zero' })]);
  });

  it('reads a full-day absence with every period', () => {
    const day = on('2026-08-25');
    expect(day.filter((r) => r.period == null)).toEqual([expect.objectContaining({ kind: 'absent', code: 'U' })]);
    expect(day.filter((r) => r.period != null)).toHaveLength(7);
  });

  it('reads excused days and single-period absences', () => {
    expect(on('2026-08-26').every((r) => r.kind === 'excused')).toBe(true);
    expect(on('2026-08-27')).toEqual([expect.objectContaining({ period: '2', kind: 'absent', classId: 'math' })]);
  });

  it('keeps activity codes as other', () => {
    expect(on('2026-09-11').length).toBeGreaterThan(0);
    expect(on('2026-09-11').every((r) => r.kind === 'other')).toBe(true);
  });

  it('lists holidays apart from school days', () => {
    expect(page.holidays.map((h) => h.date)).toEqual(['2026-09-07', '2026-12-18']);
    expect(page.dates).not.toContain('2026-09-07');
  });

  it('puts spring dates in the next calendar year', () => {
    expect(page.dates).toContain('2027-01-11');
    expect(page.dates.every((d) => d >= '2026-08-01' && d < '2027-07-01')).toBe(true);
  });

  it('records nothing for present or future days', () => {
    expect(on('2026-12-16')).toEqual([]);
    expect(on('2026-08-10')).toEqual([]);
  });

  it('reads the year totals', () => {
    expect(page.totals).toEqual(expect.objectContaining({ daysEnrolled: 82, daysPresent: 80, presentPercent: 97.5, periodsTardy: 1 }));
  });

  it('fails clearly on a page without the calendar', () => {
    expect(() => parseAttendancePage('<html><body>Sign in</body></html>')).toThrow(ParseError);
  });
});
