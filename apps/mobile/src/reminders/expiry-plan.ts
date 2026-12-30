export type ExpiryReminder = { id: string; date: Date; title: string; body: string };

export const EXPIRY_REMINDER_PREFIX = "expiry-";
/** Late enough to plan dinner, early enough to stop at the store. */
const REMINDER_HOUR = 16;
/** iOS keeps 64 waiting notifications for an app. This leaves room for cooking timers. */
const MAX_REMINDERS = 30;

function listNames(names: string[]): string {
  if (names.length > 3) return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
}

/**
 * One reminder a day at most, the afternoon before food reaches its date. Food added too late for
 * that is mentioned on the day itself.
 */
export function planExpiryReminders(items: readonly { name: string; expiresOn: string | null }[], now: Date): ExpiryReminder[] {
  const days = new Map<number, { date: Date; tomorrow: string[]; today: string[] }>();
  for (const { name, expiresOn } of items) {
    if (!expiresOn) continue;
    const [year, month, day] = expiresOn.split("-").map(Number);
    const dayBefore = new Date(year, month - 1, day - 1, REMINDER_HOUR);
    const isDayBefore = dayBefore > now;
    const date = isDayBefore ? dayBefore : new Date(year, month - 1, day, REMINDER_HOUR);
    if (date <= now) continue;
    const reminder = days.get(date.getTime()) ?? { date, tomorrow: [], today: [] };
    days.set(date.getTime(), reminder);
    const names = isDayBefore ? reminder.tomorrow : reminder.today;
    if (!names.includes(name)) names.push(name);
  }
  return [...days.values()].sort((left, right) => left.date.getTime() - right.date.getTime()).slice(0, MAX_REMINDERS)
    .map(({ date, today, tomorrow }) => ({
      id: `${EXPIRY_REMINDER_PREFIX}${date.getTime()}`,
      date,
      title: "Food to use soon",
      body: [
        today.length ? `Use today: ${listNames(today)}.` : "",
        tomorrow.length ? `Use by tomorrow: ${listNames(tomorrow)}.` : "",
      ].filter(Boolean).join(" "),
    }));
}
