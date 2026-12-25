import { isValidJalaaliDate, toGregorian, toJalaali } from 'jalaali-js';
import type { Locale } from '../i18n/messages';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export type CalendarCell = {
  iso: string;
  day: number;
  inMonth: boolean;
};

export function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    if (persian >= 0) return String(persian);
    return String(ARABIC_DIGITS.indexOf(digit));
  });
}

export function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseIsoDate(isoDate: string) {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

export function gregorianToJalaliInput(isoDate: string) {
  if (!isoDate) return '';
  const parts = parseIsoDate(isoDate);
  if (!parts) return '';
  const jalali = toJalaali(parts.year, parts.month, parts.day);
  return `${jalali.jy}/${String(jalali.jm).padStart(2, '0')}/${String(jalali.jd).padStart(2, '0')}`;
}

export function jalaliInputToGregorian(value: string) {
  const normalized = normalizeDigits(value.trim()).replaceAll('-', '/');
  const match = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidJalaaliDate(year, month, day)) return '';
  const gregorian = toGregorian(year, month, day);
  return isoDate(gregorian.gy, gregorian.gm, gregorian.gd);
}

export function parseDateInput(value: string, locale: Locale) {
  const normalized = normalizeDigits(value.trim());
  if (!normalized) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return normalized;
  if (locale === 'fa') return jalaliInputToGregorian(normalized);
  const match = normalized.replaceAll('-', '/').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return '';
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return isoDate(year, month, day);
}

export function shiftCalendarMonth(iso: string, locale: Locale, delta: number) {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  if (locale === 'fa') {
    const jalali = toJalaali(parts.year, parts.month, parts.day);
    let month = jalali.jm + delta;
    let year = jalali.jy;
    while (month > 12) {
      month -= 12;
      year += 1;
    }
    while (month < 1) {
      month += 12;
      year -= 1;
    }
    const gregorian = toGregorian(year, month, 1);
    return isoDate(gregorian.gy, gregorian.gm, gregorian.gd);
  }
  const date = new Date(parts.year, parts.month - 1 + delta, 1);
  return isoDate(date.getFullYear(), date.getMonth() + 1, 1);
}

function addDays(iso: string, days: number) {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  const date = new Date(parts.year, parts.month - 1, parts.day + days);
  return isoDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function calendarMonthGrid(iso: string, locale: Locale): CalendarCell[] {
  const parts = parseIsoDate(iso);
  if (!parts) return [];
  const firstIso =
    locale === 'fa'
      ? (() => {
          const jalali = toJalaali(parts.year, parts.month, parts.day);
          const first = toGregorian(jalali.jy, jalali.jm, 1);
          return isoDate(first.gy, first.gm, first.gd);
        })()
      : isoDate(parts.year, parts.month, 1);
  const firstParts = parseIsoDate(firstIso)!;
  const weekday = new Date(firstParts.year, firstParts.month - 1, firstParts.day).getDay();
  const startPad = locale === 'fa' ? (weekday + 1) % 7 : (weekday + 6) % 7;
  const startIso = addDays(firstIso, -startPad);
  const currentJalali = locale === 'fa' ? toJalaali(parts.year, parts.month, parts.day) : null;
  return Array.from({ length: 42 }, (_, index) => {
    const cellIso = addDays(startIso, index);
    const cell = parseIsoDate(cellIso)!;
    if (locale === 'fa' && currentJalali) {
      const jalali = toJalaali(cell.year, cell.month, cell.day);
      return {
        iso: cellIso,
        day: jalali.jd,
        inMonth: jalali.jy === currentJalali.jy && jalali.jm === currentJalali.jm,
      };
    }
    return {
      iso: cellIso,
      day: cell.day,
      inMonth: cell.year === parts.year && cell.month === parts.month,
    };
  });
}

export function weekdayLabels(locale: Locale) {
  const formatter = new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-GB', { weekday: 'short' });
  const origin = locale === 'fa' ? 7 : 2;
  return Array.from({ length: 7 }, (_, index) => formatter.format(new Date(2026, 2, origin + index)));
}

export function calendarMonthTitle(iso: string, locale: Locale) {
  const parts = parseIsoDate(iso);
  if (!parts) return '';
  const date = new Date(parts.year, parts.month - 1, parts.day);
  return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-GB', {
    month: 'long',
    year: 'numeric',
    calendar: locale === 'fa' ? 'persian' : 'gregory',
  }).format(date);
}
