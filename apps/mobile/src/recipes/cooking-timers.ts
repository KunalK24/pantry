import * as Notifications from "expo-notifications";
import { useSyncExternalStore } from "react";
import { Vibration } from "react-native";

import { changeMinutes, startClock, togglePause, type TimerClock } from "@/recipes/timer-clock";
import { requestNotifications } from "@/reminders/notifications";

export type CookingTimer = TimerClock & {
  id: string;
  recipeName: string;
  /** Position of the step it was started from. */
  step: number;
  seconds: number;
  label: string;
};
type TimerState = {
  timers: readonly CookingTimer[];
  /** False when the phone won't let a timer ring outside the app. */
  canRing: boolean;
};

/** A timer that ended while the app was closed has already rung. */
const JUST_ENDED_MS = 3_000;

// Kept outside the cooking screen, so closing it doesn't stop what's in the oven.
let state: TimerState = { timers: [], canRing: true };
let nextId = 1;
let alerts: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const endings = new Map<string, ReturnType<typeof setTimeout>>();

function update(change: Partial<TimerState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

/** Makes the phone's own alert match the timer as it is now. One at a time, so the latest change always wins. */
function updateAlert(id: string) {
  alerts = alerts.then(async () => {
    const identifier = `timer-${id}`;
    const current = state.timers.find((timer) => timer.id === id);
    if (!current || current.pausedLeft !== null) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
      await Notifications.dismissNotificationAsync(identifier);
      return;
    }
    const canRing = await requestNotifications();
    if (canRing !== state.canRing) update({ canRing });
    // Read again: it may have been paused, changed or removed while iOS was asking.
    const timer = state.timers.find((candidate) => candidate.id === id);
    if (!canRing || !timer || timer.pausedLeft !== null || timer.endsAt <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: "Time’s up", body: `${timer.label} timer for step ${timer.step + 1} of ${timer.recipeName}`, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: timer.endsAt },
    });
  }).catch(() => update({ canRing: false }));
}

function watchEnding({ id, endsAt, pausedLeft }: CookingTimer) {
  clearTimeout(endings.get(id));
  if (pausedLeft !== null) { endings.delete(id); return; }
  endings.set(id, setTimeout(() => {
    endings.delete(id);
    if (!state.canRing && Date.now() - endsAt < JUST_ENDED_MS) Vibration.vibrate([0, 500, 300, 500]);
  }, Math.max(0, endsAt - Date.now())));
}

export function startTimer(timer: Pick<CookingTimer, "recipeName" | "step" | "seconds" | "label">) {
  const now = Date.now();
  const started = { ...timer, id: `${now}-${nextId++}`, ...startClock(timer.seconds * 1000, now) };
  update({ timers: [...state.timers, started] });
  watchEnding(started);
  updateAlert(started.id);
}

function changeClock(id: string, change: (clock: TimerClock) => TimerClock) {
  const timer = state.timers.find((candidate) => candidate.id === id);
  if (!timer) return;
  const changed = { ...timer, ...change(timer) };
  update({ timers: state.timers.map((candidate) => candidate.id === id ? changed : candidate) });
  watchEnding(changed);
  updateAlert(id);
}

export function pauseOrResumeTimer(id: string) {
  changeClock(id, (clock) => togglePause(clock, Date.now()));
}

export function adjustTimer(id: string, minutes: 1 | -1) {
  changeClock(id, (clock) => changeMinutes(clock, minutes, Date.now()));
}

export function removeTimer(id: string) {
  clearTimeout(endings.get(id));
  endings.delete(id);
  update({ timers: state.timers.filter((timer) => timer.id !== id) });
  updateAlert(id);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useCookingTimers(): TimerState {
  return useSyncExternalStore(subscribe, () => state);
}
