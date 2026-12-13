import { describe, expect, it } from 'vitest';
import { quietHoursEnd } from './quiet-hours';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);

describe('quietHoursEnd', () => {
  const night = { start: '22:00', end: '07:00' };

  it('is null outside quiet hours or when none are set', () => {
    expect(quietHoursEnd(undefined, at(23))).toBeNull();
    expect(quietHoursEnd(night, at(12))).toBeNull();
    expect(quietHoursEnd(night, at(7))).toBeNull();
    expect(quietHoursEnd({ start: '08:00', end: '08:00' }, at(8))).toBeNull();
    expect(quietHoursEnd({ start: 'late', end: '07:00' }, at(23))).toBeNull();
  });

  it('holds overnight alerts until the next morning', () => {
    expect(quietHoursEnd(night, at(23, 30))).toEqual(new Date(2026, 11, 14, 7, 0));
    expect(quietHoursEnd(night, at(22))).toEqual(new Date(2026, 11, 14, 7, 0));
  });

  it('holds early-morning alerts until later the same morning', () => {
    expect(quietHoursEnd(night, at(5, 15))).toEqual(new Date(2026, 11, 13, 7, 0));
  });

  it('works for daytime quiet hours (class time)', () => {
    const school = { start: '08:00', end: '15:10' };
    expect(quietHoursEnd(school, at(9))).toEqual(new Date(2026, 11, 13, 15, 10));
    expect(quietHoursEnd(school, at(15, 10))).toBeNull();
  });
});
