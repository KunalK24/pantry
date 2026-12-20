import { isPantryItem, pantryLocations, type PantryItem, type PantryLocation } from "@pantry/shared/pantry";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, postJson } from "@/api/client";
import ExpirationDateField from "@/components/ExpirationDateField";
import { isValidPantryDate, pantryModifiers, pantryPackageUnits, validPantryDetails } from "@/pantry/item";
import { sansFont, serifFont } from "@/theme/typography";

export default function AddPantryItemForm({
  token,
  onCreated,
  onUnauthorized,
}: {
  token: string;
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
  const [location, setLocation] = useState<PantryLocation | null>(null);
  const [expiresOn, setExpiresOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  function adjustQuantity(change: number) {
    const amount = quantity.trim() ? Number(quantity) : 0;
    if (Number.isFinite(amount)) { setQuantity(String(Math.max(0, amount + change))); setError(null); }
  }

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
          location,
          expiresOn: trimmedExpiry || null,
        },
        isPantryItem,
        token,
      );
      onCreated(created, addAnother);
      if (addAnother) {
        setName(""); setQuantity(""); setUnit(""); setBrand(""); setModifiers("");
        setPackageQuantity(""); setPackageUnit(""); setExpiresOn("");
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

  return (
    <View style={styles.form}>
      <Text style={styles.heading}>Item details</Text>
      <Text style={styles.label}>Name</Text>
      <TextInput accessibilityLabel="Item name" autoCapitalize="words" autoCorrect={false} editable={!submitting} maxLength={200}
        onChangeText={(value) => { setName(value); setError(null); }} placeholder="e.g. Milk" style={styles.input} value={name} />
      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>Quantity</Text>
          <TextInput accessibilityLabel="Quantity" editable={!submitting} maxLength={100}
            onChangeText={(value) => { setQuantity(value); setError(null); }} placeholder="e.g. 2" style={styles.input} value={quantity} />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>Unit</Text>
          <TextInput accessibilityLabel="Unit" autoCorrect={false} editable={!submitting} maxLength={100}
            onChangeText={(value) => { setUnit(value); setError(null); }} placeholder="e.g. cartons" style={styles.input} value={unit} />
        </View>
      </View>
      <View style={styles.quantityActions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity by one" disabled={submitting || Boolean(quantity.trim()) && !Number.isFinite(Number(quantity))} onPress={() => adjustQuantity(-1)} style={styles.quantityButton}><Text style={styles.quantityButtonText}>−1</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Increase quantity by one" disabled={submitting || Boolean(quantity.trim()) && !Number.isFinite(Number(quantity))} onPress={() => adjustQuantity(1)} style={styles.quantityButton}><Text style={styles.quantityButtonText}>+1</Text></Pressable>
      </View>
      <Text style={styles.label}>Additional info (optional)</Text>
      <TextInput accessibilityLabel="Brand" editable={!submitting} maxLength={100} onChangeText={setBrand} placeholder="Brand" style={styles.input} value={brand} />
      <TextInput accessibilityLabel="Preparation" editable={!submitting} onChangeText={setModifiers} placeholder="diced, drained" style={styles.input} value={modifiers} />
      <View style={styles.row}>
        <TextInput accessibilityLabel="Size per package" editable={!submitting} keyboardType="decimal-pad" maxLength={20} onChangeText={setPackageQuantity} placeholder="Size per package" style={[styles.input, styles.half]} value={packageQuantity} />
        <Text style={styles.label}>Package unit</Text>
      </View>
      <View style={styles.locations}>{["", ...pantryPackageUnits].map((option) => <Pressable key={option || "none"} accessibilityRole="button" accessibilityState={{ selected: packageUnit === option }} disabled={submitting} onPress={() => setPackageUnit(option)} style={[styles.location, packageUnit === option && styles.selectedLocation]}><Text style={[styles.locationText, packageUnit === option && styles.selectedLocationText]}>{option || "None"}</Text></Pressable>)}</View>
      <Text style={styles.label}>Location</Text>
      <View style={styles.locations}>
        {[null, ...pantryLocations].map((option) => (
          <Pressable key={option ?? "none"} accessibilityRole="button" accessibilityState={{ selected: location === option }}
            disabled={submitting} onPress={() => { setLocation(option); setError(null); }}
            style={[styles.location, location === option && styles.selectedLocation]}>
            <Text style={[styles.locationText, location === option && styles.selectedLocationText]}>{option ?? "Not set"}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Expiration date (optional)</Text>
      <ExpirationDateField value={expiresOn} disabled={submitting} onChange={(value) => { setExpiresOn(value); setError(null); }} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void save()}
          style={[styles.primaryButton, submitting && styles.disabledButton]}>
          {submitting ? <ActivityIndicator accessibilityLabel="Saving item" color="#ffffff" /> : <Text style={styles.primaryText}>Save item</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void save(true)} style={[styles.quantityButton, submitting && styles.disabledButton]}><Text style={styles.quantityButtonText}>Save & add another</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  heading: { color: "#244c38", fontFamily: serifFont, fontSize: 22, fontWeight: "700", marginTop: 16 },
  label: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  input: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 46, paddingHorizontal: 12 },
  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1, gap: 10 },
  quantityActions: { flexDirection: "row", gap: 8 },
  quantityButton: { borderColor: "#35644f", borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  quantityButtonText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  locations: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  location: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  selectedLocation: { backgroundColor: "#35644f", borderColor: "#35644f" },
  locationText: { color: "#35644f", fontFamily: sansFont, fontSize: 14 },
  selectedLocationText: { color: "#ffffff", fontWeight: "600" },
  actions: { gap: 8, marginTop: 16 },
  primaryButton: { backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 48, paddingHorizontal: 16, paddingVertical: 11 },
  primaryText: { color: "#ffffff", fontFamily: sansFont, fontSize: 16, fontWeight: "600", textAlign: "center" },
  disabledButton: { opacity: 0.6 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
