/** Calendar dates as YYYY-MM-DD, handled without any time zone. */
export function addCalendarDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Days since Monday, matching how weekly plans store their meals. */
export function calendarDayOffset(date: string): number {
  return (new Date(`${date}T00:00:00.000Z`).getUTCDay() + 6) % 7;
}
