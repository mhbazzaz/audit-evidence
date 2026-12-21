import { BadRequestException } from '@nestjs/common';
import { isValidJalaaliDate, toGregorian, toJalaali } from 'jalaali-js';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN_DIGITS.indexOf(digit);
    if (persian >= 0) return String(persian);
    return String(ARABIC_DIGITS.indexOf(digit));
  });
}

export function parseBusinessDate(value: string) {
  if (typeof value !== 'string') throw new BadRequestException('Expected YYYY-MM-DD');
  const normalized = normalizeDigits(value.trim()).replaceAll('/', '-');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw new BadRequestException('Expected YYYY-MM-DD');
  const [year, month, day] = normalized.split('-').map(Number);
  if (year >= 1200 && year <= 1600) {
    if (!isValidJalaaliDate(year, month, day)) throw new BadRequestException('Invalid calendar date');
    const gregorian = toGregorian(year, month, day);
    return iso(gregorian.gy, gregorian.gm, gregorian.gd);
  }
  return iso(year, month, day);
}

export function formatJalali(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const jalali = toJalaali(year, month, day);
  return `${jalali.jy}-${String(jalali.jm).padStart(2, '0')}-${String(jalali.jd).padStart(2, '0')}`;
}

function iso(year: number, month: number, day: number) {
  const stamp = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestException('Invalid calendar date');
  }
  return stamp;
}
