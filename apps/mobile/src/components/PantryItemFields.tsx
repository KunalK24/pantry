import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import ExpirationDateField from "@/components/ExpirationDateField";
import { Field, FormSection, Stepper, formStyles, placeholderColor } from "@/components/ui/form";
import OptionPicker from "@/components/ui/OptionPicker";
import { commonPantryLocations, commonPantryUnits, pantryPackageUnits } from "@/pantry/item";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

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
export default function PantryItemFields({ values, onChange, disabled }: {
  values: PantryFieldValues;
  onChange: PantryFieldChange;
  disabled: boolean;
}) {
  const [detailsOpen, setDetailsOpen] = useState(() =>
    Boolean(values.brand || values.modifiers || values.packageQuantity || values.packageUnit));

  function step(change: number) {
    const amount = values.quantity.trim() ? Number(values.quantity) : 0;
    if (Number.isFinite(amount)) onChange("quantity", String(Math.max(0, amount + change)));
  }

  return <>
    <FormSection>
      <TextInput accessibilityLabel="Item name" autoCapitalize="words" autoCorrect={false} editable={!disabled} maxLength={200}
        onChangeText={(value) => onChange("name", value)} placeholder="Item name, e.g. Milk" placeholderTextColor={placeholderColor}
        style={styles.name} value={values.name} />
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

    <FormSection>
      <Field label="Location">
        <OptionPicker label="Location" title="Where is it kept?" value={values.location} options={commonPantryLocations} disabled={disabled}
          placeholder="Not set" noneLabel="Not set" allowCustom maxLength={60} customPlaceholder="e.g. Garage shelf"
          onChange={(value) => onChange("location", value)} />
      </Field>
      <Field label="Expires">
        <ExpirationDateField value={values.expiresOn} disabled={disabled} onChange={(value) => onChange("expiresOn", value)} />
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
          <TextInput accessibilityLabel="Brand" editable={!disabled} maxLength={100} onChangeText={(value) => onChange("brand", value)}
            placeholder="Optional" placeholderTextColor={placeholderColor} style={formStyles.input} value={values.brand} />
        </Field>
        <Field label="Preparation">
          <TextInput accessibilityLabel="Preparation" editable={!disabled} onChangeText={(value) => onChange("modifiers", value)}
            placeholder="e.g. diced, drained" placeholderTextColor={placeholderColor} style={formStyles.input} value={values.modifiers} />
        </Field>
        <View style={formStyles.row}>
          <Field label="Size per package" style={formStyles.grow}>
            <TextInput accessibilityLabel="Size per package" editable={!disabled} keyboardType="decimal-pad" maxLength={20}
              onChangeText={(value) => onChange("packageQuantity", value)} placeholder="e.g. 400" placeholderTextColor={placeholderColor}
              style={formStyles.input} value={values.packageQuantity} />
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
  name: { color: colors.text, fontFamily: sansFont, fontSize: 20, fontWeight: "600", minHeight: 36, paddingVertical: 0 },
  disclosure: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 36 },
  disclosureText: { flex: 1, gap: 2 },
  disclosureTitle: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
});
