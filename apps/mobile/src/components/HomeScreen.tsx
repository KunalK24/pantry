import { isHomeResponse, type HomeResponse } from "@pantry/shared/home";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CookedMealAction from "@/components/CookedMealAction";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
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

function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <View style={styles.sectionHeader}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    {action && onAction ? <Pressable accessibilityRole="button" hitSlop={8} onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
  </View>;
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
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now);

  return <View style={styles.screen}>
    <ScreenHeader title="Your Kitchen" subtitle={`${greeting} · ${dateLabel}`}
      actions={<HeaderButton icon={{ ios: "gearshape", android: "settings", web: "settings" }} label="Settings" onPress={() => router.push("/settings")} />} />
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}>
      {error ? <View style={styles.errorCard}>
        <Text accessibilityRole="alert" style={styles.error}>{home ? "Couldn’t refresh your kitchen." : "Couldn’t load your kitchen."}</Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setReload((value) => value + 1)}><Text style={styles.sectionAction}>Try again</Text></Pressable>
      </View> : null}

      <View style={styles.section}>
        <SectionTitle title="Today" action="Plan" onAction={() => openPlannerDay(todayOffset)} />
        {home === null ? (loading ? <ActivityIndicator accessibilityLabel="Loading today’s meals" color={colors.primary} style={styles.loader} /> : null) :
          home.todayMeals.length === 0 ? <View style={styles.emptyCard}>
            <SymbolView name={{ ios: "fork.knife", android: "restaurant", web: "restaurant" }} tintColor={colors.primary} size={22} />
            <View style={styles.emptyCopy}>
              <Text style={styles.emptyTitle}>Nothing planned yet</Text>
              <Text style={styles.body}>{home.recipeCount === 0 ? "Import a recipe, then plan when to cook it." : "Pick something to cook today."}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => home.recipeCount === 0 ? router.push("/recipes/import") : openPlannerDay(todayOffset)} style={styles.smallButton}>
              <Text style={styles.smallButtonText}>{home.recipeCount === 0 ? "Import" : "Plan"}</Text>
            </Pressable>
          </View> : home.todayMeals.map((meal) => {
            const { recipe } = meal;
            if (!recipe) return <Pressable key={meal.id} accessibilityRole="button" onPress={() => openPlannerDay(todayOffset)} style={styles.emptyCard}>
              <Text style={[styles.body, styles.emptyCopy]}>A planned recipe is no longer available.</Text>
              <Text style={styles.sectionAction}>Review</Text>
            </Pressable>;
            return <View key={meal.id} style={styles.mealCard}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`}
                  onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: recipe.id } })} style={({ pressed }) => [styles.mealMain, pressed && styles.pressed]}>
                  <RecipeCover recipe={recipe} token={session.token} style={styles.mealCover} />
                  <View style={styles.mealCopy}>
                    <Text style={styles.mealSlot}>{slotLabel(meal.mealSlot)}{recipe.timeMinutes ? ` · ${recipe.timeMinutes} min` : ""}</Text>
                    <Text numberOfLines={2} style={styles.mealName}>{recipe.name}</Text>
                    {meal.cookedMealId ? null : recipe.availability.isReady ? <Text style={styles.ready}>Everything on hand</Text> :
                      recipe.availability.total > 0 ? <Text style={styles.body}>{recipe.availability.available} of {recipe.availability.total} on hand</Text> : null}
                  </View>
                </Pressable>
              <CookedMealAction recipeId={recipe.id} recipeName={recipe.name} session={session} initialCookedMealId={meal.cookedMealId}
                plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }}
                onPantryChange={() => setReload((value) => value + 1)} />
            </View>;
          })}
      </View>

      {home && home.expiring.length > 0 ? <View style={styles.section}>
        <SectionTitle title="Use soon" action="See all" onAction={() => router.navigate({ pathname: "/pantry", params: { view: "stock" } })} />
        <View style={styles.group}>
          {home.expiring.slice(0, 4).map((item, index, shown) => {
            const expired = item.expiresOn !== null && item.expiresOn < todayKey;
            return <View key={item.id} style={[styles.groupRow, index === shown.length - 1 && styles.groupRowLast]}>
              <Text numberOfLines={1} style={styles.groupName}>{item.name}</Text>
              {item.expiresOn ? <Text style={[styles.badge, expired ? styles.badgeExpired : styles.badgeSoon]}>
                {expired ? "Expired" : item.expiresOn === todayKey ? "Today" : shortDate(item.expiresOn)}
              </Text> : null}
            </View>;
          })}
        </View>
      </View> : null}

      {home && home.recommendations.length > 0 ? <View style={styles.section}>
        <SectionTitle title="Cook from your pantry" action="All recipes" onAction={() => router.navigate({ pathname: "/pantry", params: { view: "recipes" } })} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ideas} style={styles.ideasScroller}>
          {home.recommendations.map(({ recipe, coveredCount, total }) => 
            <Pressable key={recipe.id} onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: recipe.id } })} accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}, ${coveredCount} of ${total} ingredients on hand`}
              style={({ pressed }) => [styles.idea, pressed && styles.pressed]}>
              <RecipeCover recipe={recipe} token={session.token} style={styles.ideaCover} />
              <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
              <Text style={coveredCount === total ? styles.ready : styles.body}>{coveredCount === total ? "Everything on hand" : `${coveredCount} of ${total} on hand`}</Text>
            </Pressable>)}
        </ScrollView>
      </View> : null}

              <Pressable onPress={() => router.push("/grocery-list")} accessibilityRole="button" style={({ pressed }) => [styles.groceryRow, pressed && styles.pressed]}>
          <View style={styles.groceryIcon}><SymbolView name={{ ios: "cart.fill", android: "shopping_cart", web: "shopping_cart" }} tintColor={colors.primary} size={18} /></View>
          <View style={styles.emptyCopy}>
            <Text style={styles.emptyTitle}>{home?.groceryList ? home.groceryList.name : "Groceries"}</Text>
            <Text style={styles.body}>{home?.groceryList ? `${home.groceryList.itemCount} ${home.groceryList.itemCount === 1 ? "item" : "items"}` : "Start a shopping list"}</Text>
          </View>
          <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor="#b4bcb5" size={13} weight="semibold" />
        </Pressable>
    </ScrollView>
  </View>;
}

const card = {
  backgroundColor: colors.surface, borderRadius: 16, elevation: 1,
  shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3,
} as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 24, paddingHorizontal: 20, paddingTop: 4 },
  pressed: { opacity: 0.7 },
  loader: { paddingVertical: 20 },
  section: { gap: 10 },
  sectionHeader: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  sectionTitle: { color: colors.text, fontFamily: serifFont, fontSize: 22, fontWeight: "700" },
  sectionAction: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  body: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  ready: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  emptyCard: { ...card, alignItems: "center", flexDirection: "row", gap: 12, padding: 14 },
  emptyCopy: { flex: 1, gap: 2 },
  emptyTitle: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  smallButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 16 },
  smallButtonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  mealCard: { ...card, gap: 12, padding: 12 },
  mealMain: { alignItems: "center", flexDirection: "row", gap: 14 },
  mealCover: { borderRadius: 12, height: 84, width: 84 },
  mealCopy: { flex: 1, gap: 3, minWidth: 0 },
  mealSlot: { color: colors.accent, fontFamily: sansFont, fontSize: 12, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" },
  mealName: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", lineHeight: 23 },
  group: { ...card, overflow: "hidden" },
  groupRow: {
    alignItems: "center", borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row", gap: 10, minHeight: 48, paddingHorizontal: 14,
  },
  groupRowLast: { borderBottomWidth: 0 },
  groupName: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  badge: { borderRadius: 6, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 7, paddingVertical: 3 },
  badgeSoon: { backgroundColor: colors.warningSoft, color: colors.warning },
  badgeExpired: { backgroundColor: colors.dangerSoft, color: "#9b4f40" },
  ideasScroller: { marginHorizontal: -20 },
  ideas: { gap: 12, paddingHorizontal: 20 },
  idea: { gap: 6, width: 156 },
  ideaCover: { borderRadius: 14, height: 116, width: 156 },
  ideaName: { color: colors.text, fontFamily: serifFont, fontSize: 16, fontWeight: "700", lineHeight: 20 },
  groceryRow: { ...card, alignItems: "center", flexDirection: "row", gap: 12, padding: 14 },
  groceryIcon: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 12, height: 40, justifyContent: "center", width: 40 },
  errorCard: { alignItems: "center", backgroundColor: "#fff3f1", borderColor: "#f1c7bd", borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 10, justifyContent: "space-between", padding: 14 },
  error: { color: "#9b4f40", flex: 1, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
