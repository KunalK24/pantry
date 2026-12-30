import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { adjustTimer, pauseOrResumeTimer, removeTimer, startTimer, useCookingTimers, type CookingTimer } from "@/recipes/cooking-timers";
import { formatCountdown, stepTimers } from "@/recipes/step-timers";
import { canTakeMinute, timeLeft } from "@/recipes/timer-clock";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

function useTimeLeft(timer: CookingTimer): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, []);
  // The last tick can be older than a change, which would show a second too many.
  return timeLeft(timer, Math.max(now, timer.changedAt));
}

const icons = {
  minus: { ios: "minus", android: "remove", web: "remove" },
  pause: { ios: "pause.fill", android: "pause", web: "pause" },
  resume: { ios: "play.fill", android: "play_arrow", web: "play_arrow" },
  plus: { ios: "plus", android: "add", web: "add" },
  close: { ios: "xmark", android: "close", web: "close" },
} satisfies Record<string, SymbolViewProps["name"]>;

function TimerIcon({ icon, label, color, size = 18, disabled = false, onPress }: {
  icon: keyof typeof icons; label: string; color: string; size?: number; disabled?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.icon, disabled && styles.disabled, pressed && styles.pressed]}>
    <SymbolView name={icons[icon]} tintColor={color} size={size} weight="semibold" />
  </Pressable>;
}

function TimerRow({ timer, recipeName }: { timer: CookingTimer; recipeName: string }) {
  const left = useTimeLeft(timer);
  const isDone = left === 0;
  const isPaused = timer.pausedLeft !== null;
  const countdown = formatCountdown(Math.ceil(left / 1000));
  const step = timer.recipeName === recipeName ? `Step ${timer.step + 1}` : `${timer.recipeName}, step ${timer.step + 1}`;
  const source = isPaused ? `Paused · ${step}` : step;
  const color = isDone ? colors.onPrimary : colors.primary;

  return <View style={[styles.timer, isDone && styles.timerDone]}>
    <View accessible accessibilityLabel={isDone ? `Time’s up. ${step}` : `${countdown} left. ${source}`} style={styles.timerCopy}>
      <Text maxFontSizeMultiplier={1.4} style={[styles.countdown, isPaused && styles.pausedText, isDone && styles.doneText]}>{isDone ? "Time’s up" : countdown}</Text>
      <Text numberOfLines={1} style={[styles.source, isDone && styles.doneText]}>{source}</Text>
    </View>
    {isDone ? null : <>
      <TimerIcon icon="minus" label="Take off one minute" color={color} disabled={!canTakeMinute(left)} onPress={() => adjustTimer(timer.id, -1)} />
      <TimerIcon icon={isPaused ? "resume" : "pause"} label={isPaused ? "Resume timer" : "Pause timer"} color={color} size={24} onPress={() => pauseOrResumeTimer(timer.id)} />
    </>}
    <TimerIcon icon="plus" label="Add one minute" color={color} onPress={() => adjustTimer(timer.id, 1)} />
    <View style={styles.close}>
      <TimerIcon icon="close" label={isDone ? "Clear timer" : "Cancel timer"} color={isDone ? colors.onPrimary : colors.textMuted} size={15} onPress={() => removeTimer(timer.id)} />
    </View>
  </View>;
}

/** Every timer that is running or has just ended, whichever step or recipe is open. */
export function RunningTimers({ recipeName }: { recipeName: string }) {
  const { timers, canRing } = useCookingTimers();
  if (!timers.length) return null;
  return <View style={styles.timers}>
    {timers.map((timer) => <TimerRow key={timer.id} timer={timer} recipeName={recipeName} />)}
    {canRing ? null : <Text style={styles.note}>Notifications are off, so keep Pantry open to see when time is up.</Text>}
  </View>;
}

/** A start button for each cook time written in the step. */
export function StepTimerButtons({ recipeName, step, text }: { recipeName: string; step: number; text: string }) {
  const { timers } = useCookingTimers();
  const waiting = stepTimers(text).filter(({ seconds }) =>
    !timers.some((timer) => timer.recipeName === recipeName && timer.step === step && timer.seconds === seconds));
  if (!waiting.length) return null;
  return <View style={styles.starts}>
    {waiting.map(({ seconds, label }) => <Pressable key={seconds} accessibilityRole="button" accessibilityLabel={`Start ${label} timer`}
      onPress={() => startTimer({ recipeName, step, seconds, label })} style={({ pressed }) => [styles.start, pressed && styles.pressed]}>
      <SymbolView name={{ ios: "timer", android: "timer", web: "timer" }} tintColor={colors.primary} size={18} weight="semibold" />
      <Text style={styles.startText}>Start {label}</Text>
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  timers: { gap: 8, paddingHorizontal: 20, paddingTop: 16 },
  timer: { alignItems: "center", backgroundColor: colors.mustardSoft, borderRadius: 18, flexDirection: "row", paddingLeft: 16, paddingRight: 6, paddingVertical: 8 },
  timerDone: { backgroundColor: colors.accent },
  timerCopy: { flex: 1 },
  countdown: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontVariant: ["tabular-nums"], fontWeight: "700" },
  source: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  pausedText: { color: colors.textMuted },
  doneText: { color: colors.onPrimary },
  icon: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  close: { marginLeft: 8 }, // Keeps cancelling away from adding a minute.
  disabled: { opacity: 0.3 },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  starts: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 8 },
  start: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 24, flexDirection: "row", gap: 8, minHeight: 48, paddingHorizontal: 18 },
  startText: { color: colors.primary, fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
  pressed: { opacity: 0.6 },
});
