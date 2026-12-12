import { describe, expect, it } from 'vitest';
import { classifyCode, kindFromAeriesType, mergeAttendance, newAttendanceAlerts } from './attendance';
import type { AttendanceRecord } from './types';

describe('classifyCode', () => {
  it('treats blanks and dashes as present', () => {
    for (const c of ['', '-', ' ', '.', 'p']) expect(classifyCode(c)).toBeNull();
  });
  it('uses the default codes', () => {
    expect(classifyCode('A')).toBe('absent');
    expect(classifyCode('u')).toBe('absent');
    expect(classifyCode('T')).toBe('tardy');
    expect(classifyCode('I')).toBe('excused');
    expect(classifyCode('V')).toBe('other');
  });
  it('shows unknown codes as other, never hides them', () => {
    expect(classifyCode('Z9')).toBe('other');
  });
  it("lets the district's legend win", () => {
    expect(classifyCode('T', { T: 'absent' })).toBe('absent');
    expect(classifyCode('P', { P: 'tardy' })).toBe('tardy');
    expect(classifyCode('V', { V: null })).toBeNull();
  });
});

describe('kindFromAeriesType', () => {
  it('maps the legend types', () => {
    expect(kindFromAeriesType('Present')).toBeNull();
    expect(kindFromAeriesType('Tardy')).toBe('tardy');
    expect(kindFromAeriesType('Unexcused Tdy')).toBe('tardy');
    expect(kindFromAeriesType('Excused Tdy')).toBe('tardy');
    expect(kindFromAeriesType('Excused Abs')).toBe('excused');
    expect(kindFromAeriesType('Unexcused Abs')).toBe('absent');
    expect(kindFromAeriesType('Unverified')).toBe('absent');
    expect(kindFromAeriesType('Verified Not Abs')).toBe('other');
  });
});

const rec = (date: string, kind: AttendanceRecord['kind'], period = '1'): AttendanceRecord => ({ date, kind, period, classId: `c${period}` });

describe('mergeAttendance', () => {
  it('keeps older days and lets the portal correct the days it re-sent', () => {
    const previous = [rec('2026-12-01', 'absent'), rec('2026-12-07', 'absent')];
    const latest = [rec('2026-12-07', 'excused')];
    const merged = mergeAttendance(previous, latest, ['2026-12-07', '2026-12-08']);
    expect(merged).toEqual([rec('2026-12-07', 'excused'), rec('2026-12-01', 'absent')]);
  });
  it('drops a mark the portal removed', () => {
    expect(mergeAttendance([rec('2026-12-07', 'tardy')], [], ['2026-12-07'])).toEqual([]);
  });
});

describe('newAttendanceAlerts', () => {
  it('stays quiet on the first sync', () => {
    expect(newAttendanceAlerts(undefined, [rec('2026-12-07', 'absent')])).toEqual([]);
  });
  it('alerts on new absences and tardies only', () => {
    const next = [rec('2026-12-07', 'absent'), rec('2026-12-08', 'tardy', '2'), rec('2026-12-08', 'excused', '3'), rec('2026-12-08', 'other', '4')];
    expect(newAttendanceAlerts([rec('2026-12-07', 'absent')], next)).toEqual([rec('2026-12-08', 'tardy', '2')]);
  });
  it('alerts when a mark changes to absent', () => {
    expect(newAttendanceAlerts([rec('2026-12-07', 'other')], [rec('2026-12-07', 'absent')])).toHaveLength(1);
  });
});
