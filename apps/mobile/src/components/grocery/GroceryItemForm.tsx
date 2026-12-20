import { isManualGroceryItem, shownGroceryQuantity, shownGroceryUnit, type GroceryItem } from "@pantry/shared/grocery";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { styles } from "@/components/grocery/styles";

export type ItemFields = { name: string; quantity: string; unit: string };

/** Adds an item, or edits `item`. Calculated items keep their name. */
export default function GroceryItemForm({ item, labelled = false, disabled, busy, onSubmit }: {
  item?: GroceryItem;
  /** Shows a label above each field, where there is room. */
  labelled?: boolean;
  disabled: boolean;
  busy: boolean;
  onSubmit: (fields: ItemFields) => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item ? shownGroceryQuantity(item) : "");
  const [unit, setUnit] = useState(item ? shownGroceryUnit(item) : "");
  const kind = item ? "Edit" : "New";
  const optional = item ? "" : " (optional)";

  return <View style={labelled ? styles.manualPageForm : styles.modalContent}>
    {labelled ? <Text style={styles.pageLabel}>Item name</Text> : null}
    {!item || isManualGroceryItem(item)
      ? <TextInput accessibilityLabel={`${kind} item name`} editable={!busy} maxLength={200} onChangeText={setName}
        placeholder={labelled ? "e.g. Milk" : "Item name"} style={styles.input} value={name} />
      : <Text style={styles.muted}>Recipe and plan items keep their name. You can adjust their quantity and unit.</Text>}
    <View style={styles.row}>
      <View style={styles.flex}>
        {labelled ? <Text style={styles.pageLabel}>Quantity (optional)</Text> : null}
        <TextInput accessibilityLabel={`${kind} item quantity`} editable={!busy} maxLength={100} onChangeText={setQuantity}
          placeholder={labelled ? "e.g. 2" : `Quantity${optional}`} style={styles.input} value={quantity} />
      </View>
      <View style={styles.flex}>
        {labelled ? <Text style={styles.pageLabel}>Unit (optional)</Text> : null}
        <TextInput accessibilityLabel={`${kind} item unit`} editable={!busy} maxLength={100} onChangeText={setUnit}
          placeholder={labelled ? "e.g. cartons" : `Unit${optional}`} style={styles.input} value={unit} />
      </View>
    </View>
    <Pressable accessibilityRole="button" disabled={disabled} style={styles.modalAction}
      onPress={() => onSubmit({ name: name.trim(), quantity: quantity.trim(), unit: unit.trim() })}>
      <Text style={styles.actionText}>{busy ? "Saving…" : item ? "Save item" : "Add item"}</Text>
    </Pressable>
  </View>;
}
