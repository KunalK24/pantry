import type { GroceryRecommendation } from "@pantry/shared/grocery";
import { assumedStaplesText } from "@pantry/shared/staples";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import LoadingEllipsis from "@/components/grocery/LoadingEllipsis";
import { styles } from "@/components/grocery/styles";
import RecipeCover from "@/components/RecipeCover";
import { colors } from "@/theme/colors";

const CLOSE_COUNT = 3;
const coveredCount = (idea: GroceryRecommendation) => idea.pantryCoveredNames.length + idea.groceryOverlapNames.length;
const coverage = (idea: GroceryRecommendation) => coveredCount(idea) / Math.max(idea.total, 1);

/** Recipes that mostly use what is in the pantry or already on the list. */
export default function GroceryRecipeIdeas({ recommendations, loading, error, disabled, pendingSourceKey, token, onAdd, alwaysOpen = false }: {
  recommendations: GroceryRecommendation[];
  loading: boolean;
  error: string | null;
  disabled: boolean;
  pendingSourceKey: string | null;
  token: string;
  onAdd: (recipeId: string) => void;
  /** Shows the ideas without the toggle, as on their own page. */
  alwaysOpen?: boolean;
}) {
  const [open, setExpanded] = useState(false);
  const expanded = alwaysOpen || open;
  const [showAll, setShowAll] = useState(false);
  const ideas = [...recommendations].sort((a, b) => coverage(b) - coverage(a) || a.missingNames.length - b.missingNames.length);
  const close = ideas.filter((idea) => coverage(idea) >= 0.5);
  const visible = showAll ? ideas : close.slice(0, CLOSE_COUNT);

  return <>
    {alwaysOpen ? null : <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((current) => !current)} style={styles.ideasToggle}>
      <Text style={styles.secondaryText}>Recipe Ideas{ideas.length > 0 ? ` (${ideas.length})` : ""}</Text>
      <Text style={[styles.chevron, expanded && styles.expandedChevron]}>›</Text>
    </Pressable>}
    {expanded ? <View style={close.length > 0 || showAll ? styles.recommendationsCard : styles.recommendationsSummary}>
      <Text style={styles.recommendationsTitle}>{showAll ? "More recipe ideas" : "Good pantry matches"}</Text>
      <Text style={styles.muted}>{loading ? "Looking for recipes that fit your list…" : close.length > 0
        ? "At least half the ingredients are already in your pantry or on this list."
        : "No close matches yet. Add a meal plan or recipe above to build your list."}</Text>
      {loading ? <ActivityIndicator accessibilityLabel="Loading recommended recipes" color={colors.primary} /> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!loading && !error ? visible.map((idea) =>
        <View key={idea.recipeId} style={styles.recommendationRow}>
          <RecipeCover token={token} recipe={{
            id: idea.recipeId, name: idea.name, imageUrl: idea.imageUrl ?? null, imageVersion: idea.imageVersion,
          }} />
          <View style={styles.flex}>
            <Text style={styles.recipeCardName}>{idea.name}</Text>
            <Text style={styles.muted}>{coveredCount(idea)} of {idea.total} ingredients covered · {idea.missingNames.length} missing{idea.assumedNames ? ` · ${assumedStaplesText(idea.assumedNames.length)}` : ""}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Add ${idea.name} to grocery list`}
            disabled={disabled} onPress={() => onAdd(idea.recipeId)} style={styles.symbolButton}>
            {pendingSourceKey === `recipe:${idea.recipeId}` ? <LoadingEllipsis /> : <Text style={styles.plusText}>+</Text>}
          </Pressable>
        </View>) : null}
      {!loading && !error && (showAll || ideas.length > visible.length) ? <Pressable accessibilityRole="button"
        onPress={() => setShowAll((current) => !current)} style={styles.recommendationsMore}>
        <Text style={styles.secondaryText}>{showAll ? "Show close matches" : `Browse ${ideas.length} recipe ideas`}</Text>
      </Pressable> : null}
    </View> : null}
  </>;
}
