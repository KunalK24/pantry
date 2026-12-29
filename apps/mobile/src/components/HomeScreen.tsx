import { foodArtFor, shelfArt, unknownFoodArt } from "@pantry/shared/food-art";
import { isHomeResponse, pantryIdeas, splitExpiring, type HomeResponse } from "@pantry/shared/home";
import type { PantryItem } from "@pantry/shared/pantry";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CookedMealAction from "@/components/CookedMealAction";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { FoodRow, Plank } from "@/components/Shelf";
import { localDateKey } from "@/recipes/cooking";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

function shortDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

function slotLabel(slot: string | null) {
  return slot ? slot[0].toUpperCase() + slot.slice(1) : "Today";
}

function openPlannerDay(day: number) {
  router.navigate({ pathname: "/meal-planner", params: { day: `${day}:${Date.now()}` } });
}

function SmallButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}>
    <Text style={styles.smallButtonText}>{label}</Text>
  </Pressable>;
}

function SectionTitle({ title, action, actionLabel, onAction }: { title: string; action: string; actionLabel: string; onAction: () => void }) {
  return <View style={styles.sectionHeader}>
    <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={[styles.sectionTitle, styles.sectionHeading]}>{title}</Text>
    <SmallButton label={action} accessibilityLabel={actionLabel} onPress={onAction} />
  </View>;
}

/** Up to four pantry items on a shelf with their dates. `paired` shelves share a row, so their foods stand together above a list. */
function ExpiryShelf({ title, items, todayKey, paired, expired = false }: { title: string; items: PantryItem[]; todayKey: string; paired: boolean; expired?: boolean }) {
  const shown = items.slice(0, 4);
  const date = (item: PantryItem) => item.expiresOn ? <Text style={[styles.badge, expired ? styles.badgeExpired : styles.badgeSoon]}>
    {item.expiresOn === todayKey ? "Today" : shortDate(item.expiresOn)}
  </Text> : null;

  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${shown.map(({ name }) => name).join(", ")}. Open pantry`} onPress={() => router.navigate("/pantry")}
    style={({ pressed }) => [styles.expiry, expired && styles.expiredWall, pressed && styles.pressed]}>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.sectionTitle, styles.expiryTitle]}>{title}</Text>
    {paired ? <View style={styles.expiryPaired}>
      <FoodRow foods={shelfArt(shown.map(({ name }) => name), 3)} height={48} width={140} style={styles.expiryFoods} />
      <Plank thickness={7} />
      <View style={[styles.expiryList, expired && styles.expiredCopy]}>
        {shown.map((item) => <View key={item.id} style={styles.expiryLine}>
          <Text numberOfLines={2} style={styles.expiryLineName}>{item.name}</Text>
          {date(item)}
        </View>)}
      </View>
    </View> : <View style={styles.expiryItems}>
      {shown.map((item) => <View key={item.id} style={styles.expiryItem}>
        <FoodRow foods={[foodArtFor(item.name) ?? unknownFoodArt]} height={52} width={68} style={styles.expiryFood} />
        <Plank thickness={7} />
        <View style={[styles.expiryCopy, expired && styles.expiredCopy]}>
          <Text numberOfLines={1} style={styles.expiryName}>{item.name}</Text>
          {date(item)}
        </View>
      </View>)}
    </View>}
  </Pressable>;
}

export default function HomeScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const bottomSpace = useTabBarSpace();
  const now = new Date();
  const todayKey = localDateKey(now);
  const todayOffset = (now.getDay() + 6) % 7;
  const path = `/api/home?date=${todayKey}` as const;
  const [home, setHome] = useState<HomeResponse | null>(() => peekJson(path, isHomeResponse, session.token));
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const lastReload = useRef(0);

  useFocusEffect(useCallback(() => {
    const force = lastReload.current !== reload;
    lastReload.current = reload;
    let active = true;
    setLoading(true);
    setError(false);
    getJson(path, isHomeResponse, session.token, force).then((result) => {
      if (!active) return;
      setHome(result);
      setLoading(false);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(true);
      setLoading(false);
    });
    return () => { active = false; };
  }, [clearSession, path, reload, session.token]));

  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(now);

  // With nothing to plan yet, the first step is a recipe.
  const needsRecipe = home !== null && home.recipeCount === 0 && home.todayMeals.length === 0;
  const ideas = home ? pantryIdeas(home) : { own: [], friends: [] };
  const { expired, useSoon } = splitExpiring(home?.expiring ?? [], todayKey);

  return <View style={styles.screen}>
    <ScreenHeader tone="home" foods={["tomatoes", "oil", "basil"]} title="Kitchen" subtitle={`${greeting} · ${dateLabel}`}
      actions={<>
        <HeaderButton icon={{ ios: "questionmark", android: "question_mark", web: "question_mark" }} label="How to use Pantry" onPress={() => router.push("/guide")} />
        <HeaderButton icon={{ ios: "person", android: "person", web: "person" }} label="Account" onPress={() => router.push("/account")} />
      </>} />
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}>
      {error ? <View style={styles.errorCard}>
        <Text accessibilityRole="alert" style={styles.error}>{home ? "Couldn’t refresh your kitchen." : "Couldn’t load your kitchen."}</Text>
        <SmallButton label="Try again" onPress={() => setReload((value) => value + 1)} />
      </View> : null}

      <View style={styles.section}>
        {needsRecipe ? <SectionTitle title="Today" action="Import" actionLabel="Import a recipe" onAction={() => router.push("/recipes/import")} />
          : <SectionTitle title="Today" action="Plan" actionLabel="Open today in your meal plan" onAction={() => openPlannerDay(todayOffset)} />}
        {home === null ? (loading ? <ActivityIndicator accessibilityLabel="Loading today’s meals" color={colors.primary} style={styles.loader} /> : null) :
          home.todayMeals.length === 0 ? <View style={styles.emptyCard}>
            <FoodRow foods={["bowl"]} height={44} />
            <View style={styles.emptyCopy}>
              <Text style={styles.emptyTitle}>Nothing planned yet</Text>
              <Text style={styles.body}>{needsRecipe ? "Import a recipe, then plan when to cook it." : "Pick something to cook today."}</Text>
            </View>
          </View> : home.todayMeals.map((meal) => {
            const { recipe } = meal;
            if (!recipe) return <View key={meal.id} style={styles.emptyCard}>
              <Text style={[styles.body, styles.emptyCopy]}>A planned recipe is no longer available. Tap Plan to choose another.</Text>
            </View>;
            return <View key={meal.id} style={styles.mealCard}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`}
                  onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: recipe.id } })} style={({ pressed }) => [styles.mealMain, pressed && styles.pressed]}>
                  <RecipeCover recipe={recipe} token={session.token} style={styles.mealCover} />
                  <View style={styles.mealCopy}>
                    <Text style={styles.mealSlot}>{slotLabel(meal.mealSlot)}{recipe.timeMinutes ? ` · ${recipe.timeMinutes} min` : ""}</Text>
                    <Text numberOfLines={2} style={styles.mealName}>{recipe.name}</Text>
                    {meal.cookedMealId ? null : recipe.availability.isReady ? <Text style={styles.ready}>Ready to cook</Text> :
                      recipe.availability.total > 0 ? <Text style={styles.body}>{recipe.availability.available} of {recipe.availability.total} on hand</Text> : null}
                  </View>
                </Pressable>
              <CookedMealAction recipeId={recipe.id} recipeName={recipe.name} session={session} initialCookedMealId={meal.cookedMealId}
                plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }}
                onPantryChange={() => setReload((value) => value + 1)} />
            </View>;
          })}
      </View>

      {useSoon.length + expired.length > 0 ? <View style={styles.expiryRow}>
        {useSoon.length > 0 ? <ExpiryShelf title="Use soon" items={useSoon} paired={expired.length > 0} todayKey={todayKey} /> : null}
        {expired.length > 0 ? <ExpiryShelf expired title="Expired" items={expired} paired={useSoon.length > 0} todayKey={todayKey} /> : null}
      </View> : null}

      {ideas.own.length + ideas.friends.length > 0 ? <View style={styles.section}>
        <SectionTitle title="Cook from your pantry" action="Recipes" actionLabel="Browse all recipes" onAction={() => router.navigate("/recipes")} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ideas} style={styles.ideasScroller}>
          {ideas.own.map(({ recipe, coveredCount, total }) =>
            <Pressable key={recipe.id} onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: recipe.id } })} accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}, ${coveredCount} of ${total} ingredients on hand`}
              style={({ pressed }) => [styles.idea, pressed && styles.pressed]}>
              <View style={styles.ideaClip}><RecipeCover recipe={recipe} token={session.token} style={styles.ideaCover} /></View>
              <View style={styles.ideaCopy}>
                <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
                <Text style={recipe.availability.isReady ? styles.ready : styles.body}>{recipe.availability.isReady ? "Ready to cook" : `${coveredCount} of ${total} on hand`}</Text>
              </View>
            </Pressable>)}
          {ideas.friends.map((recipe) => {
            const { available, isReady, total } = recipe.availability;
            const onHand = isReady ? "Ready to cook" : `${available} of ${total} on hand`;
            return <Pressable key={recipe.id} onPress={() => router.push({ pathname: "/friends/recipes/[id]", params: { id: recipe.id } })} accessibilityRole="button"
              accessibilityLabel={`Open ${recipe.name}, from ${recipe.owner.name}, ${onHand}`} style={({ pressed }) => [styles.idea, pressed && styles.pressed]}>
              <View style={styles.ideaClip}><RecipeCover recipe={recipe} token={session.token} style={styles.ideaCover} /></View>
              <View style={styles.ideaCopy}>
                <View style={styles.ideaHeading}>
                  <Text numberOfLines={1} style={styles.ideaFrom}>From {recipe.owner.name}</Text>
                  <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
                </View>
                <Text style={isReady ? styles.ready : styles.body}>{onHand}</Text>
              </View>
            </Pressable>;
          })}
        </ScrollView>
      </View> : null}

      <Pressable onPress={() => router.push("/grocery-list")} accessibilityRole="button" style={({ pressed }) => [styles.groceries, pressed && styles.pressed]}>
        <View style={styles.groceriesRow}>
          <View style={styles.groceriesCopy}>
            <Text numberOfLines={2} style={styles.sectionTitle}>{home?.groceryList ? home.groceryList.name : "Groceries"}</Text>
            <Text style={styles.panelBody}>{home?.groceryList ? home.groceryList.savedToBuyCount ? `${home.groceryList.savedToBuyCount} to buy` : "Nothing left to buy" : "Start a shopping list"}</Text>
          </View>
          <FoodRow foods={["greens", "milk", "apple"]} height={72} width={150} />
        </View>
        <Plank thickness={8} />
      </Pressable>
    </ScrollView>
  </View>;
}

const card = {
  backgroundColor: colors.surface, borderRadius: 24, elevation: 1,
  shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3,
} as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 28, paddingHorizontal: 20, paddingTop: 22 },
  pressed: { opacity: 0.7 },
  loader: { paddingVertical: 20 },
  section: { gap: 12 },
  sectionHeader: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between" },
  sectionTitle: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  sectionHeading: { flexShrink: 1 },
  body: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  ready: { alignSelf: "flex-start", backgroundColor: colors.mustard, borderRadius: 11, color: colors.text, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 9, paddingVertical: 4 },
  emptyCard: { ...card, alignItems: "center", flexDirection: "row", gap: 12, padding: 14 },
  emptyCopy: { flex: 1, gap: 2 },
  emptyTitle: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  smallButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 16 },
  smallButtonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  mealCard: { ...card, gap: 12, padding: 12 },
  mealMain: { alignItems: "center", flexDirection: "row", gap: 14 },
  mealCover: { borderRadius: 16, height: 104, width: 104 },
  mealCopy: { flex: 1, gap: 5, minWidth: 0 },
  mealSlot: { color: colors.accent, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  mealName: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", lineHeight: 23 },
  panelBody: { color: "#425347", fontFamily: sansFont, fontSize: 15 },
  expiryRow: { flexDirection: "row", gap: 12 },
  expiry: { backgroundColor: "#ebd5a3", borderRadius: 24, flex: 1, gap: 14, overflow: "hidden" },
  expiryTitle: { paddingHorizontal: 16, paddingTop: 16 },
  expiredWall: { backgroundColor: "#e8c3ad" },
  // Each item brings its own length of shelf, so the plank runs the full width however many there are.
  expiryItems: { flexDirection: "row" },
  expiryItem: { flex: 1, minWidth: 0 },
  expiryPaired: { flexGrow: 1 },
  expiryFoods: { height: 48, justifyContent: "center" },
  expiryList: { backgroundColor: colors.mustardSoft, flexGrow: 1, gap: 9, paddingBottom: 14, paddingHorizontal: 12, paddingTop: 12 },
  expiryLine: { alignItems: "center", flexDirection: "row", gap: 6, justifyContent: "space-between" },
  expiryLineName: { color: colors.text, flexShrink: 1, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  expiryFood: { height: 52, justifyContent: "center" },
  expiryCopy: { alignItems: "center", backgroundColor: colors.mustardSoft, flexGrow: 1, gap: 6, paddingBottom: 14, paddingHorizontal: 4, paddingTop: 10 },
  expiredCopy: { backgroundColor: "#f6e4d9" },
  expiryName: { color: colors.text, fontFamily: sansFont, fontSize: 14, fontWeight: "700", textAlign: "center" },
  badge: { borderRadius: 10, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 8, paddingVertical: 3 },
  badgeSoon: { backgroundColor: colors.mustard, color: colors.text },
  badgeExpired: { backgroundColor: colors.accent, color: "#ffffff" },
  ideasScroller: { marginHorizontal: -20, marginVertical: -4 },
  ideas: { gap: 12, paddingHorizontal: 20, paddingVertical: 4 },
  idea: { ...card, width: 176 },
  ideaClip: { borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  ideaCover: { borderRadius: 0, height: 124, width: 176 },
  ideaCopy: { flexGrow: 1, gap: 8, justifyContent: "space-between", padding: 12 },
  ideaHeading: { gap: 2 },
  ideaFrom: { color: colors.accent, fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  ideaName: { color: colors.text, fontFamily: serifFont, fontSize: 17, fontWeight: "700", lineHeight: 21 },
  groceries: { backgroundColor: colors.sage, borderRadius: 24, overflow: "hidden" },
  groceriesRow: { alignItems: "flex-end", flexDirection: "row", gap: 12, paddingHorizontal: 18, paddingTop: 18 },
  groceriesCopy: { alignSelf: "center", flex: 1, gap: 4, paddingBottom: 14 },
  errorCard: { alignItems: "center", backgroundColor: "#fff3f1", borderColor: "#f1c7bd", borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 10, justifyContent: "space-between", padding: 14 },
  error: { color: "#9b4f40", flex: 1, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
