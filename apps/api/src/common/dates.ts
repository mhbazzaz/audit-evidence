import { BadRequestException } from '@nestjs/common';

export function startOfLocalDay(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('Expected YYYY-MM-DD');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (localIsoDate(date) !== value) throw new BadRequestException('Invalid calendar date');
  return date;
}

export function endOfLocalDay(value: string) {
  const date = startOfLocalDay(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

export function localIsoDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function evidenceDates(
  input: { validFrom?: string; validUntil?: string },
  existing?: { validFrom: Date | null; validUntil: Date | null },
) {
  function parse(value: string | undefined, end: boolean) {
    if (!value) return undefined;
    if (typeof value !== 'string') throw new BadRequestException('Invalid evidence date');
    if (value.length === 10) return end ? endOfLocalDay(value) : startOfLocalDay(value);
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) throw new BadRequestException('Invalid evidence date');
    return date;
  }
  const validFrom = parse(input.validFrom, false);
  const validUntil = parse(input.validUntil, true);
  const start = validFrom ?? existing?.validFrom;
  const end = validUntil ?? existing?.validUntil;
  if (start && end && start > end) throw new BadRequestException('Invalid evidence validity range');
  return { validFrom, validUntil };
}
