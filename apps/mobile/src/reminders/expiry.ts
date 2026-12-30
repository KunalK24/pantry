import { isPantryResponse } from "@pantry/shared/pantry";
import * as Notifications from "expo-notifications";

import { getJson } from "@/api/client";
import { EXPIRY_REMINDER_PREFIX, planExpiryReminders, type ExpiryReminder } from "@/reminders/expiry-plan";
import { canNotify } from "@/reminders/notifications";

/** Goes up with every change, so work started for an older pantry or account stops. */
let latest = 0;
let queue: Promise<void> = Promise.resolve();

function replaceReminders(run: number, reminders: ExpiryReminder[]): Promise<void> {
  const replacing = queue.catch(() => undefined).then(async () => {
    if (run !== latest) return;
    const waiting = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(waiting.filter(({ identifier }) => identifier.startsWith(EXPIRY_REMINDER_PREFIX))
      .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)));
    for (const { id, date, title, body } of reminders) {
      if (run !== latest) return;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title, body, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
      });
    }
  });
  queue = replacing;
  return replacing;
}

/** Makes this phone's reminders match the pantry. Throws when the pantry can't be loaded, leaving the old reminders in place. */
export async function syncExpiryReminders(token: string): Promise<void> {
  const run = ++latest;
  if (!await canNotify()) return;
  const { items } = await getJson("/api/pantry-items", isPantryResponse, token);
  await replaceReminders(run, planExpiryReminders(items, new Date()));
}

export async function cancelExpiryReminders(): Promise<void> {
  await replaceReminders(++latest, []);
}
