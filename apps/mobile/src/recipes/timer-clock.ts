export type TimerClock = {
  endsAt: number;
  /** Milliseconds left while paused, or null while running. */
  pausedLeft: number | null;
  /** When it was last started or changed. */
  changedAt: number;
};

export const MINUTE_MS = 60_000;

export function startClock(ms: number, now: number): TimerClock {
  return { endsAt: now + ms, pausedLeft: null, changedAt: now };
}

export function timeLeft({ endsAt, pausedLeft }: TimerClock, now: number): number {
  return pausedLeft ?? Math.max(0, endsAt - now);
}

/** Pauses a running timer or resumes a paused one. One that has ended stays as it is. */
export function togglePause(clock: TimerClock, now: number): TimerClock {
  const left = timeLeft(clock, now);
  if (clock.pausedLeft !== null) return startClock(left, now);
  return left ? { ...clock, pausedLeft: left, changedAt: now } : clock;
}

/** Taking time off never ends a timer, because that is what cancelling is for. */
export function canTakeMinute(left: number): boolean {
  return left > MINUTE_MS;
}

/** Adds or takes off a minute. One that has ended counts from now. */
export function changeMinutes(clock: TimerClock, minutes: 1 | -1, now: number): TimerClock {
  const left = timeLeft(clock, now);
  if (minutes < 0 && !canTakeMinute(left)) return clock;
  const changed = left + minutes * MINUTE_MS;
  return clock.pausedLeft === null ? startClock(changed, now) : { ...clock, pausedLeft: changed, changedAt: now };
}
