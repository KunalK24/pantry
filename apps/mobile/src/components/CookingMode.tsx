import type { RecipeIngredient } from "@pantry/shared/recipe";
import { useKeepAwake } from "expo-keep-awake";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type LayoutRectangle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { NotesButton, NotesDialog } from "@/components/RecipeNotes";
import { RunningTimers, StepTimerButtons } from "@/components/cooking/CookingTimers";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

type CookingNotes = { recipeId: string; notes: string[]; token: string; onChange: (notes: string[]) => void };

/**
 * Full-screen cooking view: one step at a time in large type, with the ingredients a tap away.
 * The screen stays on while it is open, so messy hands don't need to wake the phone.
 */
export default function CookingMode({ recipeName, ingredients, steps, notes, onClose }: {
  recipeName: string;
  ingredients: RecipeIngredient[];
  steps: string[];
  /** The owner's notes, which open over the step. */
  notes?: CookingNotes;
  onClose: () => void;
}) {
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
    <CookingSteps recipeName={recipeName} ingredients={ingredients} steps={steps} notes={notes} onClose={onClose} />
  </Modal>;
}

// Kept separate so the keep-awake hook only runs while the modal's content is mounted.
function CookingSteps({ recipeName, ingredients, steps, notes, onClose }: {
  recipeName: string;
  ingredients: RecipeIngredient[];
  steps: string[];
  notes?: CookingNotes;
  onClose: () => void;
}) {
  useKeepAwake();
  const [index, setIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const last = index >= steps.length - 1;
  /** Where the open notes came from. */
  const [notesFrom, setNotesFrom] = useState<LayoutRectangle | null>(null);
  const notesButton = notes ? <NotesButton onOpen={setNotesFrom} /> : null;

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close cooking mode" hitSlop={8} onPress={onClose} style={styles.round}>
        <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} tintColor={colors.text} size={15} weight="semibold" />
      </Pressable>
      <View style={styles.headerCopy}>
        <Text numberOfLines={1} style={styles.recipe}>{recipeName}</Text>
        <View style={styles.awake}>
          <SymbolView name={{ ios: "sun.max.fill", android: "light_mode", web: "light_mode" }} tintColor={colors.textMuted} size={11} />
          <Text style={styles.awakeText}>Screen stays on</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={showIngredients ? "Show steps" : "Show ingredients"}
        accessibilityState={{ selected: showIngredients }} hitSlop={8} onPress={() => setShowIngredients((current) => !current)}
        style={[styles.round, showIngredients && styles.roundOn]}>
        <SymbolView name={{ ios: "list.bullet", android: "list", web: "list" }} tintColor={showIngredients ? colors.onPrimary : colors.text} size={15} weight="semibold" />
      </Pressable>
    </View>

    <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {steps.map((_, step) => <View key={step} style={[styles.segment, step <= index && styles.segmentOn]} />)}
    </View>

    <RunningTimers recipeName={recipeName} />

    {showIngredients ? <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.eyebrowRow}>
        <Text accessibilityRole="header" style={styles.eyebrow}>Ingredients</Text>
        {notesButton}
      </View>
      {ingredients.map((ingredient, row) => {
        const amount = [ingredient.quantity, ingredient.unit].filter(Boolean).join(" ");
        return <View key={`${row}-${ingredient.name}`} style={[styles.ingredient, row > 0 && styles.divider]}>
          <Text style={styles.ingredientName}>{ingredient.name}</Text>
          {amount ? <Text style={styles.ingredientAmount}>{amount}</Text> : null}
        </View>;
      })}
    </ScrollView> : <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.eyebrowRow}>
        <Text accessibilityRole="header" style={styles.eyebrow}>Step {index + 1} of {steps.length}</Text>
        {notesButton}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.step}>{steps[index]}</Text>
      <StepTimerButtons recipeName={recipeName} step={index} text={steps[index]} />
    </ScrollView>}

    <View style={styles.footer}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous step" disabled={index === 0}
        onPress={() => { setShowIngredients(false); setIndex((current) => Math.max(0, current - 1)); }}
        style={({ pressed }) => [styles.secondary, index === 0 && styles.dimmed, pressed && styles.pressed]}>
        <SymbolView name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }} tintColor={colors.primary} size={18} weight="semibold" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={last ? "Finish cooking" : "Next step"}
        onPress={() => { if (last) onClose(); else { setShowIngredients(false); setIndex((current) => current + 1); } }}
        style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
        <Text style={styles.primaryText}>{last ? "Done" : "Next step"}</Text>
        {last ? null : <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.onPrimary} size={16} weight="semibold" />}
      </Pressable>
    </View>
    {notes && notesFrom ? <NotesDialog {...notes} from={notesFrom} onClose={() => setNotesFrom(null)} /> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  header: { alignItems: "center", flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  round: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  roundOn: { backgroundColor: colors.primary },
  headerCopy: { alignItems: "center", flex: 1, gap: 2 },
  recipe: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  awake: { alignItems: "center", flexDirection: "row", gap: 4 },
  awakeText: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12 },
  progress: { flexDirection: "row", gap: 4, paddingHorizontal: 20, paddingTop: 16 },
  segment: { backgroundColor: colors.border, borderRadius: 3, flex: 1, height: 6 },
  segmentOn: { backgroundColor: colors.accent },
  body: { flexGrow: 1, gap: 16, paddingHorizontal: 24, paddingVertical: 28 },
  eyebrowRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "space-between", minHeight: 36 },
  eyebrow: { color: colors.accent, fontFamily: serifFont, fontSize: 22, fontWeight: "700", letterSpacing: -0.4 },
  step: { color: colors.text, fontFamily: serifFont, fontSize: 28, lineHeight: 40 },
  ingredient: { alignItems: "baseline", flexDirection: "row", gap: 12, paddingVertical: 12 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  ingredientName: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 19, lineHeight: 25 },
  ingredientAmount: { color: colors.textMuted, fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  footer: { flexDirection: "row", gap: 12, paddingBottom: 8, paddingHorizontal: 20, paddingTop: 12 },
  secondary: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 28, height: 56, justifyContent: "center", width: 64 },
  primary: {
    alignItems: "center", backgroundColor: colors.primary, borderRadius: 28, flex: 1, flexDirection: "row", gap: 8, height: 56, justifyContent: "center",
  },
  primaryText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 18, fontWeight: "700" },
  dimmed: { opacity: 0.4 },
  pressed: { opacity: 0.75 },
});
