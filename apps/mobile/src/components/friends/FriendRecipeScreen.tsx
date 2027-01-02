import { isFriendRecipeDetail, isSavedFriendRecipe, type FriendRecipeDetail } from "@pantry/shared/friends";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, getJson, peekJson, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import { FriendAvatar } from "@/components/ProfileAvatar";
import RecipeCover from "@/components/RecipeCover";
import { Fact, IngredientsCard, RecipeSource, RecipeStepList, RoundButton } from "@/components/RecipeParts";
import { Plank } from "@/components/Shelf";
import { FormButton } from "@/components/ui/form";
import { leaveFriendsScreen } from "@/navigation/back";
import { openFriendsRecipes } from "@/navigation/friends";
import { formatMealType } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const HERO_HEIGHT = 240;

/** A recipe a friend shares. It can be read here, and saved to plan, shop for or change. */
export default function FriendRecipeScreen({ id, session }: { id: string; session: Session }) {
  const { clearSession } = useAuth();
  const insets = useSafeAreaInsets();
  const path = `/api/friends/recipes/${encodeURIComponent(id)}` as const;
  const [recipe, setRecipe] = useState<FriendRecipeDetail | null>(() => peekJson(path, isFriendRecipeDetail, session.token));
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState<"save" | "plan" | null>(null);
  const savingRef = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    getJson(path, isFriendRecipeDetail, session.token, reload > 0).then((result) => {
      if (!active) return;
      setRecipe(result);
      setError(null);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      // A copy from earlier stays readable while offline, but not once it is no longer shared.
      if (caught instanceof ApiError && caught.status === 404) setRecipe(null);
      setError(caught instanceof Error ? caught.message : "Unable to load this recipe.");
    });
    return () => { active = false; };
  }, [clearSession, path, reload, session.token]));

  async function save(then: "save" | "plan") {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(then);
    try {
      const { recipeId } = await postJson(`${path}/save`, {}, isSavedFriendRecipe, session.token);
      if (then === "plan") router.dismissTo({ pathname: "/meal-planner", params: { recipeId, handoff: String(Date.now()) } });
      else router.replace({ pathname: "/recipes/[id]", params: { id: recipeId } });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Recipe not saved", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      savingRef.current = false;
      setSaving(null);
    }
  }

  const back = <RoundButton icon={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} label="Back" onPress={leaveFriendsScreen} />;
  if (!recipe) {
    return <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.plainBar}>{back}</View>
      {error ? <View style={styles.message}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <FormButton label="Try again" variant="secondary" onPress={() => { setError(null); setReload((value) => value + 1); }} />
      </View> : <ActivityIndicator accessibilityLabel="Loading recipe" color={colors.primary} style={styles.loader} />}
    </View>;
  }

  const { availability, name, owner } = recipe;
  const isReady = availability.ingredients.length > 0 && availability.ingredients.every(({ status }) => status === "full");
  const eyebrow = [`Shared by ${owner.name}`, formatMealType(recipe.mealType), recipe.timeMinutes ? `${recipe.timeMinutes} min` : null].filter(Boolean).join(" · ");
  const { savedRecipeId } = recipe;

  function openMenu() {
    showActionMenu({ tone: "recipes", title: name, options: [
      { label: `See ${owner.name}’s recipes`, icon: { ios: "book", android: "menu_book", web: "menu_book" }, onPress: () => openFriendsRecipes(owner.id) },
      { label: "Report this recipe", icon: { ios: "flag", android: "flag", web: "flag" }, destructive: true, onPress: () => router.push({ pathname: "/friends/report", params: { recipeId: id, name: owner.name } }) },
    ] });
  }

  return <View style={styles.screen}>
    <Stack.Screen options={{ statusBarStyle: "light" }} />
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} contentInsetAdjustmentBehavior="never">
      <RecipeCover recipe={recipe} token={session.token} large style={{ borderRadius: 0, height: HERO_HEIGHT + insets.top, width: "100%" }} />
      {recipe.imageUrl ? <Plank /> : null}
      <View style={styles.sheet}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${eyebrow}. See ${owner.name}’s recipes`} hitSlop={6}
          onPress={() => openFriendsRecipes(owner.id)} style={({ pressed }) => [styles.owner, pressed && styles.pressed]}>
          <FriendAvatar friend={owner} token={session.token} size={30} />
          <Text style={styles.eyebrow}>{eyebrow}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>{recipe.name}</Text>
        <View style={styles.facts}>
          <Fact icon={{ ios: "fork.knife", android: "restaurant", web: "restaurant" }} text={recipe.servings ? `${recipe.servings} servings` : "One batch"} />
          {availability.total ? <Fact icon={{ ios: "basket", android: "shopping_basket", web: "shopping_basket" }} strong={isReady}
            text={isReady ? "Everything on hand" : `${availability.available ?? 0} of ${availability.total} on hand`} /> : null}
        </View>
        {recipe.description ? <Text style={styles.description}>{recipe.description}</Text> : null}
        <RecipeSource sourceUrl={recipe.sourceUrl} />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          {savedRecipeId ? <FormButton label="Open your copy" onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: savedRecipeId } })} /> : <>
            <FormButton label="Save to my recipes" busy={saving === "save"} disabled={saving !== null} onPress={() => void save("save")} />
            <FormButton label="Save and plan it" variant="secondary" busy={saving === "plan"} disabled={saving !== null} onPress={() => void save("plan")} />
          </>}
        </View>

        <Text accessibilityRole="header" style={styles.heading}>Ingredients</Text>
        <IngredientsCard ingredients={recipe.ingredients} rows={availability.ingredients} />
        <Text accessibilityRole="header" style={styles.heading}>Steps</Text>
        <RecipeStepList steps={recipe.instructions} />
      </View>
    </ScrollView>
    <View pointerEvents="none" style={[styles.scrim, { height: insets.top + 24 }]} />
    <View pointerEvents="box-none" style={[styles.floatingBar, { top: insets.top + 8 }]}>
      {back}
      <RoundButton icon={{ ios: "ellipsis", android: "more_horiz", web: "more_horiz" }} label="More recipe actions" onPress={openMenu} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  plainBar: { flexDirection: "row", paddingHorizontal: 16 },
  message: { gap: 12, padding: 24 },
  loader: { marginTop: 40 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  pressed: { opacity: 0.7 },
  sheet: { gap: 12, paddingHorizontal: 20, paddingTop: 20 },
  owner: { alignItems: "center", flexDirection: "row", gap: 9 },
  eyebrow: { color: colors.accent, flex: 1, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 38, fontWeight: "700", letterSpacing: -1, lineHeight: 42 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  description: { color: colors.textMuted, fontFamily: sansFont, fontSize: 16, lineHeight: 24 },
  actions: { gap: 10, marginTop: 4 },
  heading: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontWeight: "700", letterSpacing: -0.6, marginTop: 14 },
  scrim: { backgroundImage: "linear-gradient(rgba(20, 32, 25, 0.6), rgba(20, 32, 25, 0))", left: 0, position: "absolute", right: 0, top: 0 },
  floatingBar: { flexDirection: "row", justifyContent: "space-between", left: 16, position: "absolute", right: 16 },
});
