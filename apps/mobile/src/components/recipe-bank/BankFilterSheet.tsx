import {
  addAvoidedFoods, avoidGroupLabels, avoidGroups, avoidNote, dietLabels, diets, maxAvoidedFoods, noBankFilters, pantryFitLabels, pantryFits,
  removeAvoidedFood, toggleAvoidGroup, type BankFilters,
} from "@pantry/shared/recipe-bank";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FilterChip, FilterGroup, FilterSheet } from "@/components/ui/filters";
import { FormInput } from "@/components/ui/form";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** Mount it to open it. Nothing changes until the person taps "Show recipes". */
export default function BankFilterSheet({ filters, onApply, onClose }: { filters: BankFilters; onApply: (filters: BankFilters) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(filters);
  const [food, setFood] = useState("");

  function addFood() {
    setDraft(addAvoidedFoods(draft, food));
    setFood("");
  }

  return <FilterSheet avoidKeyboard tone="recipes" visible applyLabel="Show recipes" onClose={onClose}
    onReset={() => { setDraft(noBankFilters); setFood(""); }} onApply={() => onApply(addAvoidedFoods(draft, food))}>
    <FilterGroup label="Fits your pantry">
      {pantryFits.map((fit) => <FilterChip tone="recipes" key={fit} label={pantryFitLabels[fit]} selected={draft.fit === fit}
        onPress={() => setDraft({ ...draft, fit: draft.fit === fit ? null : fit })} />)}
    </FilterGroup>
    <FilterGroup label="Diet">
      {diets.map((diet) => <FilterChip tone="recipes" key={diet} label={dietLabels[diet]} selected={draft.diet === diet}
        onPress={() => setDraft({ ...draft, diet: draft.diet === diet ? null : diet })} />)}
    </FilterGroup>
    <FilterGroup label="Leave out recipes with">
      {avoidGroups.map((group) => <FilterChip tone="recipes" key={group} label={avoidGroupLabels[group]} selected={draft.groups.includes(group)}
        onPress={() => setDraft(toggleAvoidGroup(draft, group))} />)}
      {draft.foods.map((item) => <FilterChip tone="recipes" key={`food:${item}`} label={item} icon="close" selected onPress={() => setDraft(removeAvoidedFood(draft, item))} />)}
    </FilterGroup>
    <View style={styles.add}>
      <FormInput accessibilityLabel="Another ingredient to leave out" autoCapitalize="none" editable={draft.foods.length < maxAvoidedFoods} maxLength={200}
        onChangeText={setFood} onSubmitEditing={addFood} placeholder="Another ingredient" returnKeyType="done" style={styles.input} submitBehavior="submit" value={food} />
      {food.trim() ? <FilterChip tone="recipes" label="Add" selected={false} onPress={addFood} /> : null}
    </View>
    <Text style={styles.note}>{avoidNote}</Text>
  </FilterSheet>;
}

const styles = StyleSheet.create({
  add: { alignItems: "center", flexDirection: "row", gap: 8 },
  input: { flex: 1 },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
});
