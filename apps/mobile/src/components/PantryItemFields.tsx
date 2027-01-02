import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import ExpirationDateField from "@/components/ExpirationDateField";
import IngredientSuggestions from "@/components/IngredientSuggestions";
import { Field, FormSection, Stepper, formStyles, placeholderColor, FoodTile, FormInput } from "@/components/ui/form";
import OptionPicker from "@/components/ui/OptionPicker";
import { commonPantryLocations, commonPantryUnits, pantryPackageUnits } from "@/pantry/item";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

export type PantryFieldValues = {
  name: string;
  quantity: string;
  unit: string;
  brand: string;
  modifiers: string;
  packageQuantity: string;
  packageUnit: string;
  /** Empty when not set. */
  location: string;
  expiresOn: string;
};

export type PantryFieldChange = <K extends keyof PantryFieldValues>(field: K, value: PantryFieldValues[K]) => void;

/** The fields shared by the add and edit pantry item sheets. Less common details start folded away. */
export default function PantryItemFields({ values, onChange, disabled, isExpiryEstimate = false, pantryNames }: {
  values: PantryFieldValues;
  /** What is in the pantry now. Given when adding, to offer foods for the name. */
  pantryNames?: readonly string[];
  isExpiryEstimate?: boolean;
  onChange: PantryFieldChange;
  disabled: boolean;
}) {
  const [detailsOpen, setDetailsOpen] = useState(() =>
    Boolean(values.brand || values.modifiers || values.packageQuantity || values.packageUnit));

  const [isNaming, setIsNaming] = useState(false);

  function step(change: number) {
    const amount = values.quantity.trim() ? Number(values.quantity) : 0;
    if (Number.isFinite(amount)) onChange("quantity", String(Math.max(0, amount + change)));
  }

  return <>
    <FormSection>
      <View style={styles.nameRow}>
        <FoodTile name={values.name} tone="pantry" />
        <TextInput accessibilityLabel="Item name" autoCapitalize="words" autoCorrect={false} editable={!disabled} maxLength={200}
          onBlur={() => setIsNaming(false)} onChangeText={(value) => { onChange("name", value); setIsNaming(true); }} placeholder="Item name, e.g. Milk" placeholderTextColor={placeholderColor}
          style={styles.name} value={values.name} />
      </View>
      {pantryNames && isNaming && !disabled ? <IngredientSuggestions typed={values.name} pantryNames={pantryNames}
        onPick={(name) => { onChange("name", name); setIsNaming(false); }} /> : null}
      <View style={formStyles.divider} />
      <View style={formStyles.row}>
        <Field label="Quantity" style={formStyles.grow}>
          <Stepper label="Quantity" value={values.quantity} disabled={disabled} onChange={(value) => onChange("quantity", value)} onStep={step} />
        </Field>
        <Field label="Unit" style={formStyles.grow}>
          <OptionPicker label="Unit" title="Unit" value={values.unit} options={commonPantryUnits} disabled={disabled}
            placeholder="None" noneLabel="No unit" allowCustom autoCapitalize="none" customPlaceholder="e.g. sprigs" onChange={(value) => onChange("unit", value)} />
        </Field>
      </View>
    </FormSection>

    <FormSection title="Storage">
      <Field label="Location">
        <OptionPicker label="Location" title="Where is it kept?" value={values.location} options={commonPantryLocations} disabled={disabled}
          placeholder="Not set" noneLabel="Not set" allowCustom maxLength={60} customPlaceholder="e.g. Garage shelf"
          onChange={(value) => onChange("location", value)} />
      </Field>
      <Field label="Expires">
        <ExpirationDateField value={values.expiresOn} isEstimate={isExpiryEstimate} disabled={disabled} onChange={(value) => onChange("expiresOn", value)} />
      </Field>
    </FormSection>

    <FormSection>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }} onPress={() => setDetailsOpen((open) => !open)} style={styles.disclosure}>
        <View style={styles.disclosureText}>
          <Text style={styles.disclosureTitle}>More details</Text>
          {!detailsOpen ? <Text style={formStyles.hint}>Brand, preparation and package size</Text> : null}
        </View>
        <SymbolView name={{ ios: detailsOpen ? "chevron.up" : "chevron.down", android: detailsOpen ? "expand_less" : "expand_more", web: detailsOpen ? "expand_less" : "expand_more" }}
          size={14} tintColor={colors.textMuted} weight="semibold" />
      </Pressable>
      {detailsOpen ? <>
        <Field label="Brand">
          <FormInput accessibilityLabel="Brand" editable={!disabled} maxLength={100} onChangeText={(value) => onChange("brand", value)}
            placeholder="Optional" value={values.brand} />
        </Field>
        <Field label="Preparation">
          <FormInput accessibilityLabel="Preparation" editable={!disabled} onChangeText={(value) => onChange("modifiers", value)}
            placeholder="e.g. diced, drained" value={values.modifiers} />
        </Field>
        <View style={formStyles.row}>
          <Field label="Size per package" style={formStyles.grow}>
            <FormInput accessibilityLabel="Size per package" editable={!disabled} keyboardType="decimal-pad" maxLength={20}
              onChangeText={(value) => onChange("packageQuantity", value)} placeholder="e.g. 400" value={values.packageQuantity} />
          </Field>
          <Field label="Unit" style={formStyles.grow}>
            {/* Package sizes are converted for matching, so only weights and volumes are allowed here. */}
            <OptionPicker label="Package unit" title="Package unit" value={values.packageUnit} options={pantryPackageUnits} disabled={disabled}
              placeholder="None" noneLabel="No unit" onChange={(value) => onChange("packageUnit", value)} />
          </Field>
        </View>
      </> : null}
    </FormSection>
  </>;
}

const styles = StyleSheet.create({
  nameRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  name: { color: colors.text, flex: 1, fontFamily: serifFont, fontSize: 21, fontWeight: "700", minHeight: 36, paddingVertical: 0 },
  disclosure: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 36 },
  disclosureText: { flex: 1, gap: 2 },
  disclosureTitle: { color: colors.primary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
});
