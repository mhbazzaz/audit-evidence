import { describe, expect, it } from 'vitest';
import {
  calendarMonthGrid,
  gregorianToJalaliInput,
  jalaliInputToGregorian,
  normalizeDigits,
  parseDateInput,
  shiftCalendarMonth,
  weekdayLabels,
} from './calendar';

describe('calendar', () => {
  it('round-trips Nowruz and accepts Persian digits', () => {
    expect(gregorianToJalaliInput('2026-03-21')).toBe('1405/01/01');
    expect(jalaliInputToGregorian('۱۴۰۵/۰۱/۰۱')).toBe('2026-03-21');
    expect(normalizeDigits('۱۴۰۵')).toBe('1405');
  });

  it('parses ISO, English, and Jalali field values', () => {
    expect(parseDateInput('2026-12-25', 'en')).toBe('2026-12-25');
    expect(parseDateInput('25/12/2026', 'en')).toBe('2026-12-25');
    expect(parseDateInput('۱۴۰۵/۱۰/۰۴', 'fa')).toBe('2026-12-25');
  });

  it('starts English weeks on Monday and Persian weeks on Saturday', () => {
    expect(weekdayLabels('en')[0]).toMatch(/Mon/i);
    expect(weekdayLabels('fa')[0]).toMatch(/شنبه|Sat/i);
  });

  it('builds a six-week Gregorian and Jalali month grid', () => {
    const gregorian = calendarMonthGrid('2026-12-25', 'en');
    const jalali = calendarMonthGrid('2026-12-25', 'fa');
    expect(gregorian).toHaveLength(42);
    expect(jalali).toHaveLength(42);
    expect(gregorian.some((cell) => cell.iso === '2026-12-25' && cell.inMonth)).toBe(true);
    expect(jalali.some((cell) => cell.iso === '2026-12-25' && cell.inMonth)).toBe(true);
    expect(shiftCalendarMonth('2026-03-21', 'fa', 1)).toBe('2026-04-21');
  });
});
