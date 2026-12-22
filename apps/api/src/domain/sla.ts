export function addBusinessHours(
  start: Date,
  hours: number,
  weekendDays: number[],
  holidays: string[],
  timezone = 'Asia/Tehran',
) {
  if (!Number.isFinite(hours) || hours < 0 || hours > 10000 || !Number.isFinite(start.getTime())) throw new RangeError('Invalid SLA duration');
  const clock = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let time = start.getTime();
  let remaining = hours * 3600000;
  for (let i = 0; remaining > 0; i++) {
    if (i > 120000) throw new RangeError('Unreachable SLA deadline');
    const parts = Object.fromEntries(clock.formatToParts(time).map(part => [part.type, part.value]));
    const iso = [parts.year, parts.month, parts.day].join('-');
    const day = new Date(iso).getUTCDay();
    const next = (60 - Number(parts.minute)) * 60000 - time % 60000;
    if (weekendDays.includes(day) || holidays.includes(iso) || +parts.hour < 8 || +parts.hour >= 17) {
      time += next;
      continue;
    }
    const used = Math.min(next, remaining);
    remaining -= used;
    time += used;
  }
  return new Date(time);
}

export function isOverdue(dueDate: Date, status: string, now = new Date()) {
  if (['ACCEPTED', 'CLOSED', 'CANCELLED', 'COMPLETED'].includes(status)) return false;
  return dueDate.getTime() < now.getTime();
}
