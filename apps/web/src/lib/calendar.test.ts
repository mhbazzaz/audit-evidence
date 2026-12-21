import { describe, expect, it } from 'vitest';
import { gregorianToJalaliInput, jalaliInputToGregorian, normalizeDigits } from './calendar';

describe('calendar', () => {
  it('round-trips Nowruz and accepts Persian digits', () => {
    expect(gregorianToJalaliInput('2026-03-21')).toBe('1405/01/01');
    expect(jalaliInputToGregorian('۱۴۰۵/۰۱/۰۱')).toBe('2026-03-21');
    expect(normalizeDigits('۱۴۰۵')).toBe('1405');
  });
});
