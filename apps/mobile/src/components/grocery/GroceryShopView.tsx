import { groupByAisle } from "@pantry/shared/aisle";
import { shelfArt } from "@pantry/shared/food-art";
import {
  groceryAmountText, groceryNeedText, groceryRecipeAmount, isManualGroceryItem, shouldCheckAtHome, type GroceryItem, type GroceryList, type GroceryPreview,
} from "@pantry/shared/grocery";
import { receiptText } from "@pantry/shared/receipt";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import GroceryShopRow from "@/components/grocery/GroceryShopRow";
import { EmptyShelf, FoodRow, Plank } from "@/components/Shelf";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

export type AddSource = "plan" | "recipes" | "manual" | "ideas";

function sourceLabel(item: GroceryItem, list: GroceryList, preview: GroceryPreview | null) {
  if (isManualGroceryItem(item)) return undefined;
  const recipeIds = preview?.lines.find((line) => line.id === item.lineKey)?.recipeIds ?? [];
  const simpleMeals = preview?.simpleMeals ?? [];
  const onlyName = recipeIds.length === 1 ? [...(preview?.recipes ?? []), ...simpleMeals].find((meal) => meal.id === recipeIds[0])?.name : undefined;
  if (recipeIds.some((id) => simpleMeals.some((meal) => meal.id === id) || list.recipes.some((entry) => entry.recipeId === id && entry.source === "WEEKLY_PLAN"))) {
    return onlyName ? `Meal plan · ${onlyName}` : "Meal plan";
  }
  return onlyName ?? (recipeIds.length > 1 ? `${recipeIds.length} recipes` : undefined);
}

const emptyChoices: { source: AddSource; label: string; icon: SymbolViewProps["name"] }[] = [
  { source: "plan", label: "From this week's plan", icon: { ios: "calendar", android: "calendar_month", web: "calendar_month" } },
  { source: "recipes", label: "From recipes", icon: { ios: "book", android: "menu_book", web: "menu_book" } },
];

/** The checklist: items to buy grouped by store section, then the cart, then finishing the trip. */
export default function GroceryShopView({
  list, preview, previewFailed, isOffline, disabled, togglesDisabled, notice, onToggle, onEdit, onRemove, onAdd, onTransfer, onScanReceipt, onStartNewTrip,
}: {
  list: GroceryList;
  preview: GroceryPreview | null;
  previewFailed: boolean;
  isOffline: boolean;
  disabled: boolean;
  togglesDisabled: boolean;
  /** A one-off message, such as after adding a meal plan. */
  notice?: string | null;
  onToggle: (item: GroceryItem) => void;
  onEdit: (item: GroceryItem) => void;
  onRemove: (item: GroceryItem) => Promise<boolean>;
  onAdd: (source: AddSource) => void;
  onTransfer: () => void;
  onScanReceipt: () => void;
  onStartNewTrip: () => void;
}) {
  const [showCart, setShowCart] = useState(false);
  const lines = new Map(preview?.lines.map((line) => [line.id, line]));
  const items = list.items.filter((item) => !item.dismissed);
  const remaining = items.filter((item) => !item.checked);
  const inCart = items.filter((item) => item.checked);
  const transferable = inCart.filter((item) => !item.transferred && item.purchaseInstanceId);
  const isComplete = items.length > 0 && remaining.length === 0;

  const mayBeAtHome = (item: GroceryItem) => shouldCheckAtHome(item, lines.get(item.lineKey));
  const homeChecks = remaining.filter(mayBeAtHome)
    .sort((left, right) => left.name.localeCompare(right.name));
  const sections: { title: string; items: GroceryItem[] }[] = [
    ...groupByAisle(remaining.filter((item) => !mayBeAtHome(item))),
    ...(homeChecks.length ? [{ title: "Check at home first", items: homeChecks }] : []),
  ];

  const renderRow = (item: GroceryItem, index: number) => {
    const line = lines.get(item.lineKey);
    const pantry = line?.pantryAmounts ?? preview?.itemPantryAmounts?.[item.lineKey];
    const note = item.transferred ? "Added to pantry this trip"
      : [item.checked || mayBeAtHome(item) ? null : groceryNeedText(item), line?.isStaple && mayBeAtHome(item) && !item.checked ? "One of your staples" : null, sourceLabel(item, list, preview), pantry?.length && !item.checked ? `In pantry: ${pantry.join(" · ")}` : null].filter(Boolean).join(" · ");
    return <GroceryShopRow key={item.lineKey} item={item} first={index === 0}
      amount={mayBeAtHome(item) ? groceryRecipeAmount(item) : groceryAmountText(item)}
      note={note || undefined} warning={line?.pantryCheck || line?.isStaple ? undefined : line?.warning}
      disabled={disabled || Boolean(item.transferred)} toggleDisabled={togglesDisabled || Boolean(item.transferred)}
      onToggle={() => onToggle(item)} onEdit={() => onEdit(item)} onDelete={() => onRemove(item)} />;
  };

  if (items.length === 0) {
    return <EmptyShelf foods={["bread", "milk", "apple"]} title={`Nothing on ${list.name} yet`}
      body="Fill it from your meal plan or recipes, or type an item above.">
      <View style={styles.emptyChoices}>
        {emptyChoices.map(({ source, label, icon }) => <Pressable key={source} accessibilityRole="button" disabled={disabled}
          onPress={() => onAdd(source)} style={({ pressed }) => [styles.emptyChoice, pressed && styles.pressed]}>
          <SymbolView name={icon} tintColor={colors.primary} size={18} weight="semibold" />
          <Text style={styles.emptyChoiceText}>{label}</Text>
          <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.textMuted} size={12} weight="semibold" />
        </Pressable>)}
      </View>
    </EmptyShelf>;
  }

  const scanButton = <Pressable accessibilityRole="button" disabled={disabled} onPress={onScanReceipt} style={[styles.secondary, styles.action, disabled && styles.dimmed]}>
    <Text style={styles.secondaryText}>{receiptText.action}</Text>
  </Pressable>;
  const percent = Math.round(inCart.length / items.length * 100);
  return <View style={styles.wrap}>
    <View style={styles.progress} accessible accessibilityLabel={`${inCart.length} of ${items.length} items in your cart`}>
      <View style={styles.progressRow}>
        <View style={styles.progressText}>
          <Text style={styles.progressCount}>{remaining.length ? `${remaining.length} to buy` : "All done"}</Text>
          <Text style={styles.progressNote}>{inCart.length} of {items.length} in cart</Text>
        </View>
        {/* The shelf fills with what is in the cart. */}
        <FoodRow foods={shelfArt(inCart.map(({ name }) => name), 4)} height={62} width={180} settle />
      </View>
      <Plank thickness={8} />
      <View style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]} /></View>
    </View>
    {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
    {isOffline ? <Text accessibilityRole="alert" style={styles.warning}>You seem to be offline. Keep shopping: your ticks save when you reconnect.</Text> : null}
    {previewFailed ? <Text style={styles.muted}>Pantry amounts are unavailable right now.</Text> : null}

    {sections.map((section) => <View key={section.title} style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
      <View style={styles.card}>{section.items.map(renderRow)}</View>
    </View>)}

    {isComplete ? <View style={styles.doneCard}>
      <Text style={styles.emptyTitle}>Shopping done</Text>
      <Text style={styles.muted}>{transferable.length ? "Put what you bought into your pantry, or start fresh next time." : "Start a new trip to reuse this list."}</Text>
      {transferable.length ? <Pressable accessibilityRole="button" disabled={disabled} onPress={onTransfer} style={[styles.primary, disabled && styles.dimmed]}>
        <Text style={styles.primaryText}>Add to pantry</Text>
      </Pressable> : null}
      {scanButton}
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onStartNewTrip} style={[styles.secondary, disabled && styles.dimmed]}>
        <Text style={styles.secondaryText}>Start new trip</Text>
      </Pressable>
    </View> : null}

    {inCart.length ? <View style={styles.section}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showCart || isComplete }} disabled={isComplete}
        onPress={() => setShowCart((open) => !open)} style={styles.cartToggle}>
        <Text style={styles.sectionTitle}>In cart · {inCart.length}</Text>
        {isComplete ? null : <Text style={styles.toggleText}>{showCart ? "Hide" : "Show"}</Text>}
      </Pressable>
      {/* A finished list offers this in the card above. */}
      {!isComplete ? <View style={styles.actions}>
        {transferable.length ? <Pressable accessibilityRole="button" disabled={disabled} onPress={onTransfer} style={[styles.secondary, styles.action, disabled && styles.dimmed]}>
          <Text style={styles.secondaryText}>Add to pantry</Text>
        </Pressable> : null}
        {scanButton}
      </View> : null}
      {showCart || isComplete ? <View style={styles.card}>{inCart.map(renderRow)}</View> : null}
    </View> : <View style={styles.actions}>{scanButton}</View>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 18 },
  actions: { flexDirection: "row", gap: 10 },
  action: { flexGrow: 1 },
  muted: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  notice: { color: colors.primary, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  warning: { color: colors.warning, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  progress: { backgroundColor: colors.sage, borderRadius: 24, overflow: "hidden" },
  progressRow: { alignItems: "flex-end", flexDirection: "row", gap: 10, minHeight: 82, paddingHorizontal: 18, paddingTop: 16 },
  progressText: { flex: 1, gap: 2, paddingBottom: 12 },
  progressCount: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  progressNote: { color: "#425347", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  track: { backgroundColor: "#dfe9da", height: 8 },
  fill: { backgroundColor: colors.primary, height: 8 },
  section: { gap: 8 },
  sectionTitle: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", letterSpacing: -0.3 },
  card: {
    backgroundColor: colors.surface, borderRadius: 20, overflow: "hidden",
    shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
  },
  cartToggle: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 32 },
  toggleText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  emptyTitle: { color: colors.text, fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  emptyChoices: { marginTop: 6 },
  emptyChoice: {
    alignItems: "center", borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: 12, minHeight: 50,
  },
  emptyChoiceText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  pressed: { opacity: 0.6 },
  doneCard: { backgroundColor: colors.warningSoft, borderRadius: 24, gap: 10, padding: 18 },
  primary: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 23, justifyContent: "center", minHeight: 46 },
  primaryText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  secondary: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 23, justifyContent: "center", minHeight: 46 },
  secondaryText: { color: colors.primary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  dimmed: { opacity: 0.5 },
});
