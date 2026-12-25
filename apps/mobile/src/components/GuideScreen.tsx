import { router, Stack } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FoodRow, Plank } from "@/components/Shelf";
import { guideProgress } from "@/guide/progress";
import { guideSteps, type GuideStep } from "@/guide/steps";
import { colors, shelfTones } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

function closeGuide() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

/** One page: the tab's own shelf, then what to do there. */
function GuidePage({ step, width, active }: { step: GuideStep; width: number; active: boolean }) {
  const insets = useSafeAreaInsets();
  const { wall, disc, text } = shelfTones[step.tone];
  return <View accessibilityElementsHidden={!active} importantForAccessibility={active ? "auto" : "no-hide-descendants"} style={{ width }}>
    <View style={[styles.wall, { backgroundColor: wall, paddingTop: insets.top + 60 }]}>
      <View style={[styles.disc, { backgroundColor: disc, height: width * 0.95, width: width * 0.95 }]} />
      {/* The wall doesn’t scroll, so its text stops growing before it crowds out the steps. */}
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.title, { color: text }]}>{step.title}</Text>
      <Text maxFontSizeMultiplier={1.3} style={[styles.intro, { color: text }]}>{step.intro}</Text>
      <FoodRow foods={step.foods} height={104} width={width - 80} settle style={styles.foods} />
    </View>
    <Plank />
    <ScrollView contentContainerStyle={styles.content}>
      {step.actions.map((action, index) => <View key={action.title} accessible style={styles.action}>
        <View style={styles.number}><Text maxFontSizeMultiplier={1.2} style={styles.numberText}>{index + 1}</Text></View>
        <View style={styles.actionCopy}>
          <Text style={styles.actionTitle}>{action.title}</Text>
          <Text style={styles.actionDetail}>{action.detail}</Text>
        </View>
      </View>)}
      <Text style={styles.tip}><Text style={styles.tipLead}>{step.tip.lead}</Text> {step.tip.detail}</Text>
    </ScrollView>
  </View>;
}

/** How to use Pantry, one tab at a time. Swipe or use the buttons; "Go to…" opens the tab the step is about. */
export default function GuideScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(guideProgress.get);
  // Kept as one object: a new one on each render would send the pager back to where it started.
  const [startOffset] = useState({ x: index * width, y: 0 });
  const step = guideSteps[index];
  const { isDark, text } = shelfTones[step.tone];
  const isLast = index === guideSteps.length - 1;

  function show(next: number) {
    pager.current?.scrollTo({ x: next * width, animated: true });
  }

  function finish() {
    guideProgress.set(0);
    closeGuide();
  }

  function tryStep() {
    guideProgress.set(index + 1);
    router.dismissTo(step.href);
  }

  return <View style={styles.screen}>
    <Stack.Screen options={{ statusBarStyle: isDark ? "light" : "dark" }} />
    <ScrollView ref={pager} horizontal pagingEnabled bounces={false} showsHorizontalScrollIndicator={false} contentOffset={startOffset}
      scrollEventThrottle={16} onScroll={({ nativeEvent }) => {
        const next = Math.round(nativeEvent.contentOffset.x / width);
        setIndex(Math.max(0, Math.min(guideSteps.length - 1, next)));
      }} style={styles.grow}>
      {guideSteps.map((entry, entryIndex) => <GuidePage key={entry.href} step={entry} width={width} active={entryIndex === index} />)}
    </ScrollView>

    <View style={[styles.top, { top: insets.top + 4 }]}>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.4} style={[styles.count, { color: text }]}>Step {index + 1} of {guideSteps.length}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close guide" hitSlop={8} onPress={finish} style={styles.close}>
        <Text maxFontSizeMultiplier={1.4} style={[styles.closeText, { color: text }]}>{isLast ? "Close" : "Skip"}</Text>
      </Pressable>
    </View>

    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.progress}>
        {guideSteps.map((entry, entryIndex) => <View key={entry.href} style={[styles.bar, entryIndex <= index && styles.barDone]} />)}
      </View>
      <View style={styles.buttons}>
        {/* Nothing left to continue after the last step, so it only needs Done. */}
        {isLast ? null : <Pressable accessibilityRole="button" onPress={tryStep} style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit style={[styles.buttonText, styles.secondaryText]}>Go to {step.tab}</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={isLast ? "Finish guide" : `Next: ${guideSteps[index + 1].title}`}
          onPress={() => { if (isLast) finish(); else show(index + 1); }} style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={1.4} style={[styles.buttonText, styles.primaryText]}>{isLast ? "Done" : "Next"}</Text>
        </Pressable>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  grow: { flex: 1 },
  wall: { overflow: "hidden", paddingHorizontal: 24 },
  disc: { borderRadius: 999, position: "absolute", right: -70, top: "34%" },
  title: { fontFamily: serifFont, fontSize: 38, fontWeight: "700", letterSpacing: -1, lineHeight: 42 },
  intro: { fontFamily: sansFont, fontSize: 17, lineHeight: 23, marginTop: 8 },
  foods: { alignSelf: "center", marginTop: 20 },
  content: { gap: 18, padding: 24, paddingBottom: 16 },
  action: { flexDirection: "row", gap: 14 },
  number: { alignItems: "center", backgroundColor: colors.mustard, borderRadius: 18, height: 36, justifyContent: "center", width: 36 },
  numberText: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "700" },
  actionCopy: { flex: 1, gap: 2 },
  actionTitle: { color: colors.text, fontFamily: sansFont, fontSize: 17, fontWeight: "700", lineHeight: 22 },
  actionDetail: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  tip: { backgroundColor: colors.mustardSoft, borderRadius: 18, color: "#425347", fontFamily: sansFont, fontSize: 15, lineHeight: 21, overflow: "hidden", paddingHorizontal: 16, paddingVertical: 13 },
  tipLead: { color: colors.text, fontWeight: "700" },
  top: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", left: 24, minHeight: 44, position: "absolute", right: 24 },
  count: { fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  close: { justifyContent: "center", minHeight: 44 },
  closeText: { fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  footer: { gap: 14, paddingHorizontal: 24, paddingTop: 12 },
  progress: { flexDirection: "row", gap: 6 },
  bar: { backgroundColor: "#dfe6da", borderRadius: 3, flex: 1, height: 6 },
  barDone: { backgroundColor: colors.primary },
  buttons: { flexDirection: "row", gap: 10 },
  button: { alignItems: "center", borderRadius: 26, flex: 1, justifyContent: "center", minHeight: 52, paddingHorizontal: 12 },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.primarySoft },
  buttonText: { fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.primary },
  pressed: { opacity: 0.7 },
});
