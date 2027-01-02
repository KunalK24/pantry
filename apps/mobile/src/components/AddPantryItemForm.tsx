import { findBankIngredient, isIngredientNamesResponse } from "@pantry/shared/ingredient-bank";
import { isPantryItem, type PantryItem } from "@pantry/shared/pantry";
import { estimateUseBy } from "@pantry/shared/shelf-life";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ApiError, getJson, postJson } from "@/api/client";
import PantryItemFields, { type PantryFieldChange, type PantryFieldValues } from "@/components/PantryItemFields";
import { Banner, FormButton } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { isValidPantryDate, pantryModifiers, validPantryDetails } from "@/pantry/item";
import { localDateKey } from "@/recipes/cooking";
import { colors } from "@/theme/colors";

export default function AddPantryItemForm({
  token,
  onCreated,
  onUnauthorized,
  onClose,
}: {
  token: string;
  onClose: () => void;
  onCreated: (item: PantryItem, addAnother: boolean) => void;
  onUnauthorized: () => void;
}) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [brand, setBrand] = useState("");
  const [modifiers, setModifiers] = useState("");
  const [packageQuantity, setPackageQuantity] = useState("");
  const [packageUnit, setPackageUnit] = useState("");
  // Null until someone picks or clears a location. Until then it is where the bank says this food is kept.
  const [chosenLocation, setChosenLocation] = useState<string | null>(null);
  const location = chosenLocation ?? findBankIngredient(name)?.location ?? "";
  // Null until someone picks or clears a date. Until then the estimate follows the name, unit and location.
  const [chosenExpiry, setChosenExpiry] = useState<string | null>(null);
  const expiresOn = chosenExpiry ?? estimateUseBy({ name, unit, location }, localDateKey(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [pantryNames, setPantryNames] = useState<string[]>([]);

  useEffect(() => {
    let isCurrent = true;
    // These only mark what is already in the pantry, so the form still works without them.
    getJson("/api/ingredient-names", isIngredientNamesResponse, token)
      .then(({ names }) => { if (isCurrent) setPantryNames(names); }, () => undefined);
    return () => { isCurrent = false; };
  }, [token]);

  async function save(addAnother = false) {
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
    setError(null);
    try {
      const created = await postJson(
        "/api/pantry-items",
        {
          name: trimmedName,
          ...(trimmedQuantity ? { quantity: trimmedQuantity } : {}),
          ...(trimmedUnit ? { unit: trimmedUnit } : {}),
          ...(brand.trim() ? { brand: brand.trim() } : {}),
          ...(parsedModifiers.length ? { modifiers: parsedModifiers } : {}),
          ...(packageQuantity.trim() ? { packageQuantity: packageQuantity.trim(), packageUnit } : {}),
          location: location.trim() || null,
          expiresOn: trimmedExpiry || null,
        },
        isPantryItem,
        token,
      );
      onCreated(created, addAnother);
      if (addAnother) {
        setPantryNames((current) => [created.name, ...current]);
        setName(""); setQuantity(""); setUnit(""); setBrand(""); setModifiers("");
        setPackageQuantity(""); setPackageUnit(""); setChosenExpiry(null);
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        onUnauthorized();
        return;
      }
      if (caught instanceof ApiError && caught.status === 409) {
        setError("An item with this name is already in your pantry.");
      } else if (caught instanceof ApiError && caught.status === 400) {
        setError("Check the item details and try again.");
      } else {
        setError(caught instanceof Error ? caught.message : "Unable to add this item. Try again.");
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const values: PantryFieldValues = { name, quantity, unit, brand, modifiers, packageQuantity, packageUnit, location, expiresOn };
  const setters: { [K in keyof PantryFieldValues]: (value: PantryFieldValues[K]) => void } = {
    name: setName, quantity: setQuantity, unit: setUnit, brand: setBrand, modifiers: setModifiers,
    packageQuantity: setPackageQuantity, packageUnit: setPackageUnit, location: setChosenLocation, expiresOn: setChosenExpiry,
  };
  const change: PantryFieldChange = (field, value) => { setters[field](value); setError(null); };

  return (
    <View style={styles.screen}>
      <SheetHeader tone="pantry" title="Add item"
        left={{ label: "Cancel", accessibilityLabel: "Close pantry form", disabled: submitting, onPress: onClose }}
        right={{ label: "Save", accessibilityLabel: "Save item", busy: submitting, onPress: () => void save() }} />
      {error ? <View style={styles.banner}><Banner>{error}</Banner></View> : null}
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        <PantryItemFields values={values} pantryNames={pantryNames} isExpiryEstimate={chosenExpiry === null} onChange={change} disabled={submitting} />
        <FormButton label="Save & add another" variant="secondary" disabled={submitting} onPress={() => void save(true)} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  banner: { paddingHorizontal: 16, paddingTop: 16 },
  content: { gap: 20, padding: 16, paddingBottom: 48 },
});
