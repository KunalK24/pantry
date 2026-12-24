import { isManualGroceryItem, purchasedGroceryAmount, type GroceryItem } from "@pantry/shared/grocery";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Banner, Field, FormSection, SheetHeader, formStyles, placeholderColor } from "@/components/ui/form";
import OptionPicker from "@/components/ui/OptionPicker";
import { commonPantryUnits } from "@/pantry/item";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

export type ItemFields = { name: string; quantity: string; unit: string };

/** A sheet that adds an item, or edits `item`. Items from recipes keep their name. */
export default function GroceryItemForm({ item, busy, disabled, error, onSubmit, onClose }: {
  item?: GroceryItem;
  busy: boolean;
  disabled: boolean;
  error: string | null;
  onSubmit: (fields: ItemFields) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item ? purchasedGroceryAmount(item).quantity : "");
  const [unit, setUnit] = useState(item ? purchasedGroceryAmount(item).unit : "");
  const nameEditable = !item || isManualGroceryItem(item);
  const submit = () => onSubmit({ name: name.trim(), quantity: quantity.trim(), unit: unit.trim() });

  return <View style={styles.screen}>
    <SheetHeader title={item ? "Edit item" : "Add item"}
      left={{ label: "Cancel", accessibilityLabel: "Cancel item", disabled: busy, onPress: onClose }}
      right={{ label: item ? "Save" : "Add", accessibilityLabel: item ? "Save item" : "Add item", busy, disabled, onPress: submit }} />
    {error ? <View style={styles.banner}><Banner>{error}</Banner></View> : null}
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <FormSection hint={nameEditable ? undefined : "Items from recipes and plans keep their name. You can change how much to buy."}>
        {nameEditable ? <TextInput accessibilityLabel="Item name" autoFocus={!item} editable={!busy} maxLength={200} onChangeText={setName}
          onSubmitEditing={submit} placeholder="Item name, e.g. Milk" placeholderTextColor={placeholderColor} returnKeyType="done"
          style={styles.name} value={name} /> : <Text style={styles.name}>{name}</Text>}
        <View style={formStyles.divider} />
        <View style={formStyles.row}>
          <Field label="Quantity" style={formStyles.grow}>
            <TextInput accessibilityLabel="Quantity" editable={!busy} maxLength={100} onChangeText={setQuantity}
              placeholder="e.g. 2" placeholderTextColor={placeholderColor} style={formStyles.input} value={quantity} />
          </Field>
          <Field label="Unit" style={formStyles.grow}>
            <OptionPicker label="Unit" title="Unit" value={unit} options={commonPantryUnits} disabled={busy} placeholder="None"
              noneLabel="No unit" allowCustom autoCapitalize="none" customPlaceholder="e.g. sprigs" onChange={setUnit} />
          </Field>
        </View>
      </FormSection>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  banner: { paddingHorizontal: 16 },
  content: { gap: 12, padding: 16 },
  name: { color: colors.text, fontFamily: sansFont, fontSize: 20, fontWeight: "600", minHeight: 36, paddingVertical: 0 },
});
