import { isPantryItem, pantryLocations, type PantryItem, type PantryLocation } from "@pantry/shared/pantry";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, putJson } from "@/api/client";
import ExpirationDateField from "@/components/ExpirationDateField";
import { isValidPantryDate, pantryModifiers, pantryPackageUnits, validPantryDetails } from "@/pantry/item";
import { sansFont, serifFont } from "@/theme/typography";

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
  const [location, setLocation] = useState<PantryLocation | null>(
    pantryLocations.find((option) => option === item.location) ?? null,
  );
  const [locationTouched, setLocationTouched] = useState(false);
  const [expiresOn, setExpiresOn] = useState(item.expiresOn ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const hasLegacyLocation = item.location !== null && !pantryLocations.some((option) => option === item.location);

  function adjustQuantity(change: number) {
    const amount = quantity.trim() ? Number(quantity) : 0;
    if (Number.isFinite(amount)) { setQuantity(String(Math.max(0, amount + change))); setError(null); }
  }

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
    if (hasLegacyLocation && !locationTouched) {
      setError("Choose a location, or Not set, before saving this item.");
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
          location,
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

  return (
    <View style={styles.form}>
      <Text style={styles.heading}>Edit {item.name}</Text>
      <Text style={styles.label}>Name</Text>
      <TextInput accessibilityLabel="Item name" autoCapitalize="words" autoCorrect={false} editable={!submitting} maxLength={200}
        onChangeText={(value) => { setName(value); setError(null); }} style={styles.input} value={name} />
      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Quantity</Text>
          <TextInput accessibilityLabel="Quantity" editable={!submitting} maxLength={100}
            onChangeText={(value) => { setQuantity(value); setError(null); }} style={styles.input} value={quantity} />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Unit</Text>
          <TextInput accessibilityLabel="Unit" autoCorrect={false} editable={!submitting} maxLength={100}
            onChangeText={(value) => { setUnit(value); setError(null); }} style={styles.input} value={unit} />
        </View>
      </View>
      <View style={styles.quantityActions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity by one" disabled={submitting || Boolean(quantity.trim()) && !Number.isFinite(Number(quantity))} onPress={() => adjustQuantity(-1)} style={styles.secondaryButton}><Text style={styles.secondaryText}>−1</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Increase quantity by one" disabled={submitting || Boolean(quantity.trim()) && !Number.isFinite(Number(quantity))} onPress={() => adjustQuantity(1)} style={styles.secondaryButton}><Text style={styles.secondaryText}>+1</Text></Pressable>
      </View>
      <Text style={styles.label}>Additional info (optional)</Text>
      <TextInput accessibilityLabel="Brand" editable={!submitting} maxLength={100} onChangeText={(value) => { setBrand(value); setDetailsTouched(true); setError(null); }} placeholder="Brand" style={styles.input} value={brand} />
      <TextInput accessibilityLabel="Preparation" editable={!submitting} onChangeText={(value) => { setModifiers(value); setDetailsTouched(true); setError(null); }} placeholder="diced, drained" style={styles.input} value={modifiers} />
      <TextInput accessibilityLabel="Size per package" editable={!submitting} keyboardType="decimal-pad" maxLength={20} onChangeText={(value) => { setPackageQuantity(value); setDetailsTouched(true); setError(null); }} placeholder="Size per package" style={styles.input} value={packageQuantity} />
      <Text style={styles.label}>Package size unit</Text>
      <View style={styles.locations}>{["", ...pantryPackageUnits].map((option) => <Pressable key={option || "none"} accessibilityRole="button" accessibilityState={{ selected: packageUnit === option }} disabled={submitting} onPress={() => { setPackageUnit(option); setDetailsTouched(true); setError(null); }} style={[styles.location, packageUnit === option && styles.selectedLocation]}><Text style={[styles.locationText, packageUnit === option && styles.selectedLocationText]}>{option || "None"}</Text></Pressable>)}</View>
      <Text style={styles.label}>Location</Text>
      {hasLegacyLocation ? (
        <Text style={styles.legacyLocation}>Current location: {item.location}. Choose a listed location to replace it.</Text>
      ) : null}
      <View style={styles.locations}>
        {[null, ...pantryLocations].map((option) => (
          <Pressable key={option ?? "none"} accessibilityRole="button" accessibilityState={{ selected: location === option && (!hasLegacyLocation || locationTouched) }}
            disabled={submitting} onPress={() => { setLocation(option); setLocationTouched(true); setError(null); }}
            style={[styles.location, location === option && (!hasLegacyLocation || locationTouched) && styles.selectedLocation]}>
            <Text style={[styles.locationText, location === option && (!hasLegacyLocation || locationTouched) && styles.selectedLocationText]}>{option ?? "Not set"}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Expiration date (optional)</Text>
      <ExpirationDateField value={expiresOn} disabled={submitting} onChange={(value) => { setExpiresOn(value); setError(null); }} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={submitting} onPress={onCancel} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Cancel</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void save()}
          style={[styles.primaryButton, submitting && styles.disabledButton]}>
          {submitting ? <ActivityIndicator accessibilityLabel="Saving item" color="#ffffff" /> : <Text style={styles.primaryText}>Save changes</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 14, borderWidth: 1, gap: 10, padding: 18 },
  heading: { color: "#244c38", fontFamily: serifFont, fontSize: 21, fontWeight: "700", marginBottom: 2 },
  label: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  legacyLocation: { color: "#465a4d", fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  input: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 46, paddingHorizontal: 12 },
  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1, gap: 10 },
  quantityActions: { flexDirection: "row", gap: 8 },
  locations: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  location: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  selectedLocation: { backgroundColor: "#35644f", borderColor: "#35644f" },
  locationText: { color: "#35644f", fontFamily: sansFont, fontSize: 14 },
  selectedLocationText: { color: "#ffffff", fontWeight: "600" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 8 },
  secondaryButton: { borderColor: "#35644f", borderRadius: 9, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 11 },
  secondaryText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  primaryButton: { backgroundColor: "#35644f", borderRadius: 9, minWidth: 110, paddingHorizontal: 16, paddingVertical: 11 },
  primaryText: { color: "#ffffff", fontFamily: sansFont, fontSize: 16, fontWeight: "600", textAlign: "center" },
  disabledButton: { opacity: 0.6 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
