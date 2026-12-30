export type StepTimer = { seconds: number; label: string };

const fractions: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const words: Record<string, number> = {
  "half an": 0.5, "half a": 0.5, an: 1, a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15, twenty: 20, thirty: 30, "forty-five": 45,
};
const NUMBER = `\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?\\s*[½¼¾⅓⅔]?|[½¼¾⅓⅔]|\\b(?:${Object.keys(words).join("|")})\\b`;
const UNIT = "(hours?|hrs?|hr|h|minutes?|mins?|seconds?|secs?)\\b";
/** "20 minutes", "20 to 25 minutes", "1-hour" and "1 hour and 30 minutes". */
const DURATION = new RegExp(
  `(?<![\\d./])(${NUMBER})(?:\\s*(?:-|–|—|\\bto\\b|\\bor\\b)\\s*(${NUMBER}))?[\\s-]*(?:more\\s+)?${UNIT}(?:\\s+(?:and\\s+)?(${NUMBER})[\\s-]*${UNIT})?`, "giu");
const MIN_SECONDS = 10;
const MAX_SECONDS = 24 * 60 * 60;
const MAX_TIMERS = 4;

function amount(text: string): number {
  const value = text.trim().toLowerCase();
  if (value in words) return words[value];
  const symbol = fractions[value.slice(-1)] ?? 0;
  const plain = symbol ? value.slice(0, -1).trim() : value;
  return symbol + plain.split(/\s+/u).filter(Boolean).reduce((total, part) => {
    const [top, bottom] = part.split("/").map(Number);
    return total + (bottom === undefined ? top : top / bottom);
  }, 0);
}

function unitSeconds(unit: string): number {
  const first = unit[0].toLowerCase();
  return first === "h" ? 3600 : first === "m" ? 60 : 1;
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const rest = seconds % 60;
  return [hours && `${hours} hr`, minutes && `${minutes} min`, rest && `${rest} sec`].filter(Boolean).join(" ");
}

/** "20:00", or "1:05:00" from an hour up. */
export function formatCountdown(seconds: number): string {
  const padded = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return hours ? `${hours}:${padded(minutes)}:${padded(seconds % 60)}` : `${minutes}:${padded(seconds % 60)}`;
}

/** The cook times written in a step. A range such as "20 to 25 minutes" starts at its short end, so the food is checked in time. */
export function stepTimers(step: string): StepTimer[] {
  const found: { from: number; to: number; start: number; end: number }[] = [];
  for (const match of step.matchAll(DURATION)) {
    const [text, low, high, unit, extra, extraUnit] = match;
    const start = match.index;
    // "Stir every 5 minutes" is how often, not how long.
    if (/\b(every|per)\s+$/iu.test(step.slice(0, start))) continue;
    const size = unitSeconds(unit);
    const added = extra && unitSeconds(extraUnit) < size ? amount(extra) * unitSeconds(extraUnit) : 0;
    const from = Math.round(amount(low) * size + (high ? 0 : added));
    const to = Math.round(high ? amount(high) * size + added : from);
    const previous = found[found.length - 1];
    // "45 minutes to 1 hour" is one range with a unit on each side.
    if (previous && previous.from === previous.to && to > previous.from && /^\s*(-|–|—|to|or)\s*$/iu.test(step.slice(previous.end, start))) {
      previous.to = to;
      previous.end = start + text.length;
    } else {
      found.push({ from, to, start, end: start + text.length });
    }
  }
  const timers = found.filter(({ from }) => from >= MIN_SECONDS && from <= MAX_SECONDS)
    .map(({ from }) => ({ seconds: from, label: formatDuration(from) }));
  return timers.filter((timer, index) => timers.findIndex(({ seconds }) => seconds === timer.seconds) === index).slice(0, MAX_TIMERS);
}
