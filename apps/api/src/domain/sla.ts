export function addBusinessHours(
  start: Date,
  hours: number,
  weekendDays: number[],
  holidays: string[],
) {
  const cursor = new Date(start);
  let remaining = hours;
  while (remaining > 0) {
    cursor.setHours(cursor.getHours() + 1);
    const day = cursor.getDay();
    const iso = cursor.toISOString().slice(0, 10);
    if (weekendDays.includes(day) || holidays.includes(iso)) continue;
    remaining -= 1;
  }
  return cursor;
}

export function isOverdue(dueDate: Date, status: string, now = new Date()) {
  if (['ACCEPTED', 'CLOSED', 'CANCELLED', 'COMPLETED'].includes(status)) return false;
  return dueDate.getTime() < now.getTime();
}
