import {
  isManualGroceryItem, shownGroceryQuantity, shownGroceryUnit, type GroceryItem, type GroceryList, type GroceryPreview,
} from "@pantry/shared/grocery";
import { Pressable, Text, View } from "react-native";

import GroceryShopRow from "@/components/grocery/GroceryShopRow";
import { styles } from "@/components/grocery/styles";

export type BuildSection = "plan" | "recipes" | "manual";

function sourceLabel(item: GroceryItem, list: GroceryList, preview: GroceryPreview | null) {
  if (isManualGroceryItem(item)) return "Added manually";
  const recipeIds = preview?.lines.find((line) => line.id === item.lineKey)?.recipeIds ?? [];
  const onlyName = recipeIds.length === 1 ? preview?.recipes.find((recipe) => recipe.id === recipeIds[0])?.name : undefined;
  if (recipeIds.some((id) => list.recipes.some((entry) => entry.recipeId === id && entry.source === "WEEKLY_PLAN"))) {
    return onlyName ? `Meal plan · ${onlyName}` : "From meal plan";
  }
  return onlyName ? `From ${onlyName}` : recipeIds.length > 1 ? `From ${recipeIds.length} recipes` : undefined;
}

/** The list while shopping: what is left, what is in the cart, and finishing the trip. */
export default function GroceryShopView({
  list, preview, previewFailed, isOffline, disabled, togglesDisabled, onToggle, onEdit, onRemove, onAddItem, onBuild, onTransfer, onStartNewTrip,
}: {
  list: GroceryList;
  preview: GroceryPreview | null;
  previewFailed: boolean;
  isOffline: boolean;
  disabled: boolean;
  togglesDisabled: boolean;
  onToggle: (item: GroceryItem) => void;
  onEdit: (item: GroceryItem) => void;
  onRemove: (item: GroceryItem) => Promise<boolean>;
  onAddItem: () => void;
  onBuild: (section: BuildSection) => void;
  onTransfer: () => void;
  onStartNewTrip: () => void;
}) {
  const lines = new Map(preview?.lines.map((line) => [line.id, line]));
  const items = list.items.filter((item) => !item.dismissed);
  const needsPantryCheck = (item: GroceryItem) => Number(Boolean(lines.get(item.lineKey)?.pantryCheck));
  const remaining = items.filter((item) => !item.checked).sort((left, right) => needsPantryCheck(right) - needsPantryCheck(left));
  const inCart = items.filter((item) => item.checked);
  const transferable = inCart.filter((item) => !item.transferred && item.purchaseInstanceId);
  const isComplete = items.length > 0 && remaining.length === 0;
  const purchasedPercent = items.length ? Math.round(inCart.length / items.length * 100) : 0;

  const renderItem = (item: GroceryItem) => {
    const line = lines.get(item.lineKey);
    return <View key={item.lineKey} style={styles.transferItemWrap}>
      <GroceryShopRow item={item} quantity={shownGroceryQuantity(item)} unit={shownGroceryUnit(item)}
        warning={line?.warning} sourceLabel={sourceLabel(item, list, preview)} pantryAmounts={line?.pantryAmounts ?? preview?.itemPantryAmounts?.[item.lineKey]}
        pantryCheck={item.checked ? undefined : line?.pantryCheck}
        disabled={disabled || Boolean(item.transferred)} toggleDisabled={togglesDisabled || Boolean(item.transferred)}
        onToggle={() => onToggle(item)} onEdit={() => onEdit(item)} onDelete={() => onRemove(item)} />
      {item.transferred ? <Text style={styles.transferredLabel}>Added to pantry this trip</Text> : null}
    </View>;
  };

  return <View style={styles.detail}>
    <View style={styles.shopHeading}>
      <Text style={styles.heading}>Items to buy</Text>
      <Text style={styles.muted}>{remaining.length} remaining</Text>
    </View>
    {items.length > 0 ? <View style={styles.progressCard}>
      <Text style={styles.progressLabel}>{inCart.length} of {items.length} purchased</Text>
      <View accessibilityLabel={`Shopping progress ${purchasedPercent} percent`} style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${purchasedPercent}%` }]} />
      </View>
    </View> : null}
    {isOffline ? <Text accessibilityRole="alert" style={styles.error}>You seem to be offline. Keep shopping: your ticks will save when you reconnect.</Text> : null}
    {previewFailed ? <Text style={styles.muted}>Pantry amounts are unavailable right now.</Text> : null}
    {items.length > 0 ? <Text style={styles.muted}>Tap an item to edit · swipe left to remove</Text> : <View style={styles.emptyCard}>
      <Text style={styles.itemName}>Your list is empty</Text>
      <Text style={styles.muted}>Choose how to make your shopping list.</Text>
      <Pressable accessibilityRole="button" onPress={() => onBuild("plan")} style={styles.emptyPrimary}>
        <Text style={styles.actionText}>Use meal plan</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => onBuild("recipes")} style={styles.emptySecondary}>
        <Text style={styles.secondaryText}>Add recipes</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onAddItem} style={styles.emptySecondary}>
        <Text style={styles.secondaryText}>Add an item</Text>
      </Pressable>
    </View>}
    {isComplete ? <Text style={styles.completion}>All items checked. Shopping is done!</Text> : null}
    {remaining.map(renderItem)}
    {inCart.length > 0 ? <Text style={styles.checkedHeading}>In your cart · {inCart.length}</Text> : null}
    {inCart.map(renderItem)}
    {isComplete && transferable.length > 0 ? <Pressable accessibilityRole="button" disabled={disabled}
      onPress={onTransfer} style={[styles.action, disabled && styles.disabled]}>
      <Text style={styles.actionText}>Add purchased to pantry · {transferable.length}</Text>
    </Pressable> : null}
    {inCart.some((item) => item.transferred) ? <Text style={styles.muted}>Items already added to pantry can be purchased again after you start a new shopping trip.</Text> : null}
    {isComplete ? <Pressable accessibilityRole="button" disabled={disabled}
      onPress={onStartNewTrip} style={[styles.secondary, disabled && styles.disabled]}>
      <Text style={styles.secondaryText}>Start new shopping trip</Text>
    </Pressable> : null}
  </View>;
}
