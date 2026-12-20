import { MAX_GROCERY_RECIPES, type GroceryItem } from "@pantry/shared/grocery";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import GroceryBuildRow from "@/components/grocery/GroceryBuildRow";
import type { BuildSection } from "@/components/grocery/GroceryShopView";
import GroceryRecipeIdeas from "@/components/grocery/GroceryRecipeIdeas";
import { styles } from "@/components/grocery/styles";
import type { GroceryListApi } from "@/hooks/grocery/useGroceryList";

const COLLAPSED_COUNT = 6;
const sections: { key: BuildSection; title: string }[] = [
  { key: "plan", title: "Meal Plan" },
  { key: "recipes", title: "Recipes" },
  { key: "manual", title: "Manual Item" },
];

/** The list while planning: where items come from, and recipe ideas that fit it. */
export default function GroceryBuildView({ groceries, token, justImportedWeek, onOpenSection, onShop, onRemove, onAddRecipe }: {
  groceries: GroceryListApi;
  token: string;
  justImportedWeek: boolean;
  onOpenSection: (section: BuildSection) => void;
  onShop: () => void;
  onRemove: (item: GroceryItem) => Promise<boolean>;
  onAddRecipe: (recipeId: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const { list, preview, busy, conflict, error } = groceries;
  if (!list) return null;

  const disabled = busy || conflict;
  const lines = new Map(preview?.lines.map((line) => [line.id, line]));
  const recentKeys = new Set(groceries.recentlyAddedKeys);
  const items = list.items.filter((item) => !item.dismissed);
  const recentFirst = [
    ...items.filter((item) => recentKeys.has(item.lineKey)),
    ...items.filter((item) => !recentKeys.has(item.lineKey)),
  ];
  const remaining = items.filter((item) => !item.checked).length;

  return <View style={styles.detail}>
    {justImportedWeek ? <View style={styles.handoffCard}>
      <Text style={styles.handoffTitle}>Meal plan added to {list.name}</Text>
      <Text style={styles.muted}>{remaining === 0 ? "Everything for these meals is covered. There are no items to buy." : `${remaining} ${remaining === 1 ? "item" : "items"} to buy. Your list is saved and ready to shop.`}</Text>
      {remaining > 0 ? <Pressable accessibilityRole="button" onPress={onShop} style={styles.handoffAction}>
        <Text style={styles.actionText}>Start shopping</Text>
      </Pressable> : null}
    </View> : null}
    <Text style={styles.heading}>Add to this list</Text>
    <Text style={styles.sourceHeading}>Add from</Text>
    <View style={styles.sourceChoices}>
      {sections.map(({ key, title }) => (
        <Pressable key={key} accessibilityRole="button" disabled={disabled} onPress={() => onOpenSection(key)}
          style={({ pressed }) => [styles.sourceButton, pressed && styles.sourceButtonPressed, disabled && styles.disabled]}>
          <Text numberOfLines={2} style={styles.sourceButtonText}>{title}</Text>
        </Pressable>
      ))}
    </View>
    <View style={styles.buildListSummary}>
      <View style={styles.buildSummaryHeading}>
        <Text style={styles.buildSummaryTitle}>Items in this list</Text>
        <View style={styles.buildSummaryRule} />
        <Text style={styles.buildSummaryCount}>{items.length} {items.length === 1 ? "item" : "items"}</Text>
      </View>
      <Text style={styles.buildSaveStatus}>{busy ? "Saving…" : error ? "Check the message above" : "Saved automatically"}</Text>
      {items.length === 0 ? <Text style={styles.muted}>Items you add will appear here.</Text> :
        (showAll ? recentFirst : recentFirst.slice(0, COLLAPSED_COUNT)).map((item) =>
          <GroceryBuildRow key={item.lineKey} item={item} pantryAmounts={lines.get(item.lineKey)?.pantryAmounts ?? preview?.itemPantryAmounts?.[item.lineKey]}
            disabled={disabled} onDelete={() => onRemove(item)} />)}
      {items.length > COLLAPSED_COUNT ? <Pressable accessibilityRole="button" onPress={() => setShowAll((current) => !current)} style={styles.buildSummaryLink}>
        <Text style={styles.secondaryText}>{showAll ? "Show fewer items" : `Show all ${items.length} items`}</Text>
      </Pressable> : null}
      {items.length > 0 ? <Pressable accessibilityRole="button" onPress={onShop} style={styles.buildSummaryLink}>
        <Text style={styles.secondaryText}>View all in Shop →</Text>
      </Pressable> : null}
    </View>
    <GroceryRecipeIdeas
      disabled={disabled || list.recipes.length >= MAX_GROCERY_RECIPES}
      error={groceries.previewError}
      loading={groceries.previewLoading}
      onAdd={onAddRecipe}
      pendingSourceKey={groceries.pendingSourceKey}
      recommendations={preview?.recommendations ?? []}
      token={token}
    />
  </View>;
}
