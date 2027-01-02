import { addSimpleIngredients, MAX_SIMPLE_MEAL_INGREDIENTS, MAX_SIMPLE_MEAL_NAME, simpleMealFrom, type SimpleMealText } from "@pantry/shared/simple-meal";
import { useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Field, FoodTile, FormInput, FormSection, formStyles, IconButton } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** The form for a meal without a recipe. It fills its sheet. */
export default function SimpleMealForm({ context, initial, saveLabel, leaveLabel, onSave, onLeave }: {
  /** The day, shown under the title. */
  context: string;
  initial: SimpleMealText;
  saveLabel: string;
  leaveLabel: string;
  onSave: (meal: SimpleMealText) => void;
  onLeave: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [ingredients, setIngredients] = useState(initial.ingredients);
  const [typed, setTyped] = useState("");
  const typedRef = useRef<ComponentRef<typeof TextInput>>(null);
  const meal = simpleMealFrom(name, ingredients, typed);

  function addTyped() {
    setIngredients((current) => addSimpleIngredients(current, typed));
    setTyped("");
    typedRef.current?.focus();
  }

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
    <SheetHeader tone="planner" foods={["tub", "bag"]} title="A meal without a recipe" subtitle={context}
      left={{ label: leaveLabel, onPress: onLeave }}
      right={{ label: saveLabel, disabled: !meal, onPress: () => { if (meal) onSave(meal); } }} />
    <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
      <FormSection>
        <Field label="Name">
          <FormInput accessibilityLabel="Name" autoFocus={!initial.name} maxLength={MAX_SIMPLE_MEAL_NAME} onChangeText={setName} returnKeyType="done" value={name} />
        </Field>
      </FormSection>
      <FormSection title="Ingredients (optional)" hint="These go on your grocery list. Include an amount, such as “1 cup yogurt”, to add it up over the week.">
        {ingredients.map((ingredient) => <View key={ingredient} style={styles.ingredient}>
          <FoodTile name={ingredient} size={36} tone="planner" />
          <Text style={styles.ingredientName}>{ingredient}</Text>
          <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={`Remove ${ingredient}`}
            onPress={() => setIngredients((current) => current.filter((other) => other !== ingredient))} />
        </View>)}
        {ingredients.length < MAX_SIMPLE_MEAL_INGREDIENTS ? <Field label="Add an ingredient">
          <View style={styles.adding}>
            <FormInput ref={typedRef} accessibilityLabel="Add an ingredient" maxLength={MAX_SIMPLE_MEAL_NAME} onChangeText={setTyped}
              onSubmitEditing={() => { if (typed.trim()) addTyped(); else typedRef.current?.blur(); }} returnKeyType="done" style={formStyles.grow} submitBehavior="submit" value={typed} />
            <IconButton disabled={!typed.trim()} icon={{ ios: "plus.circle.fill", android: "add_circle", web: "add_circle" }} label="Add this ingredient" onPress={addTyped} tone="primary" />
          </View>
        </Field> : null}
      </FormSection>
    </ScrollView>
  </KeyboardAvoidingView>;
}

/** The same form in its own sheet, for a meal already on the plan. */
export function SimpleMealSheet({ context, meal, onSave, onClose }: {
  context: string; meal: SimpleMealText; onSave: (meal: SimpleMealText) => void; onClose: () => void;
}) {
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <SimpleMealForm context={context} initial={meal} leaveLabel="Cancel" onLeave={onClose} onSave={onSave} saveLabel="Save" />
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 20, padding: 16, paddingBottom: 40 },
  ingredient: { alignItems: "center", flexDirection: "row", gap: 12 },
  ingredientName: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  adding: { alignItems: "center", flexDirection: "row", gap: 6 },
});
