import { isPantryItem, type PantryItem } from "@pantry/shared/pantry";
import { useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ApiError, putJson } from "@/api/client";
import PantryItemFields, { type PantryFieldChange, type PantryFieldValues } from "@/components/PantryItemFields";
import { Banner } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { isValidPantryDate, pantryModifiers, validPantryDetails } from "@/pantry/item";
import { colors } from "@/theme/colors";

export default function EditPantryItemForm({
  item,
  token,
  onSaved,
  onCancel,
  onUnauthorized,
  onMissing,
  onSubmittingChange,
}: {
  item: PantryItem;
  token: string;
  onSaved: (saved: PantryItem) => void;
  onCancel: () => void;
  onUnauthorized: () => void;
  onMissing: () => void;
  onSubmittingChange?: (submitting: boolean) => void;
}) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity ?? "");
  const [unit, setUnit] = useState(item.unit ?? "");
  const [brand, setBrand] = useState(item.brand ?? "");
  const [modifiers, setModifiers] = useState(item.modifiers.join(", "));
  const [packageQuantity, setPackageQuantity] = useState(item.packageQuantity ?? "");
  const [packageUnit, setPackageUnit] = useState(item.packageUnit ?? "");
  const [detailsTouched, setDetailsTouched] = useState(false);
  const [location, setLocation] = useState(item.location ?? "");
  const [expiresOn, setExpiresOn] = useState(item.expiresOn ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function save() {
    if (submittingRef.current) return;
    const trimmedName = name.trim().replace(/\s+/gu, " ");
    const trimmedQuantity = quantity.trim();
    const trimmedUnit = unit.trim();
    const trimmedExpiry = expiresOn.trim();

    if (!trimmedName || trimmedName.length > 200) {
      setError("Enter a name of up to 200 characters.");
      return;
    }
    if (trimmedQuantity.length > 100 || trimmedUnit.length > 100) {
      setError("Quantity and unit must each be 100 characters or less.");
      return;
    }
    const parsedModifiers = pantryModifiers(modifiers);
    if (!validPantryDetails(brand, parsedModifiers, packageQuantity, packageUnit)) {
      setError("Check brand, preparation, and package size. Enter a positive size with a unit together.");
      return;
    }
    if (trimmedExpiry && !isValidPantryDate(trimmedExpiry)) {
      setError("Choose a valid expiration date.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    onSubmittingChange?.(true);
    setError(null);
    try {
      const unchangedName = trimmedName === item.name.trim().replace(/\s+/gu, " ");
      const saved = await putJson(
        `/api/pantry-items/${item.id}`,
        {
          name: trimmedName,
          ...(trimmedQuantity ? { quantity: trimmedQuantity } : {}),
          ...(trimmedUnit ? { unit: trimmedUnit } : {}),
          // The server reparses these on every PUT; retain web corrections if the name is unchanged.
          ...(unchangedName || detailsTouched ? {
            brand: brand.trim() || null,
            modifiers: parsedModifiers,
            packageQuantity: packageQuantity.trim() || null,
            packageUnit: packageUnit || null,
          } : {}),
          location: location.trim() || null,
          expiresOn: trimmedExpiry || null,
        },
        isPantryItem,
        token,
      );
      onSaved(saved);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        onUnauthorized();
        return;
      }
      if (caught instanceof ApiError && caught.status === 404) {
        onMissing();
        return;
      }
      if (caught instanceof ApiError && caught.status === 409) {
        setError("An item with this name is already in your pantry.");
      } else if (caught instanceof ApiError && caught.status === 400) {
        setError("Check the item details and try again.");
      } else {
        setError(caught instanceof Error ? caught.message : "Unable to save this item. Try again.");
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      onSubmittingChange?.(false);
    }
  }

  const values: PantryFieldValues = { name, quantity, unit, brand, modifiers, packageQuantity, packageUnit, location, expiresOn };
  const setters: { [K in keyof PantryFieldValues]: (value: PantryFieldValues[K]) => void } = {
    name: setName, quantity: setQuantity, unit: setUnit, brand: setBrand, modifiers: setModifiers,
    packageQuantity: setPackageQuantity, packageUnit: setPackageUnit, location: setLocation, expiresOn: setExpiresOn,
  };
  const change: PantryFieldChange = (field, value) => {
    setters[field](value);
    if (field === "brand" || field === "modifiers" || field === "packageQuantity" || field === "packageUnit") setDetailsTouched(true);
    setError(null);
  };

  return (
    <View style={styles.screen}>
      <SheetHeader tone="pantry" title="Edit item"
        left={{ label: "Cancel", accessibilityLabel: "Cancel editing", disabled: submitting, onPress: onCancel }}
        right={{ label: "Save", accessibilityLabel: "Save changes", busy: submitting, onPress: () => void save() }} />
      {error ? <View style={styles.banner}><Banner>{error}</Banner></View> : null}
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        <PantryItemFields values={values} onChange={change} disabled={submitting} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  banner: { paddingHorizontal: 16, paddingTop: 16 },
  content: { gap: 20, padding: 16, paddingBottom: 48 },
});
