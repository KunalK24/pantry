import { isHomeResponse, type HomeResponse } from "@pantry/shared/home";
import { availabilityLabel } from "@pantry/shared/recipe";
import { Link, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CookedMealAction from "@/components/CookedMealAction";
import RecipeCover from "@/components/RecipeCover";
import { localDateKey } from "@/recipes/cooking";
import { sansFont, serifFont } from "@/theme/typography";

function dateLabel(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

export default function HomeScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const todayKey = localDateKey(new Date());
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

  return <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.heroHeading}>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>HOME</Text>
            <Text style={styles.title}>Your Kitchen</Text>
            {home ? <Text style={styles.heroSummary}>{home.pantryCount} pantry items · {home.recipeCount} recipes</Text> : null}
          </View>
          <Link href="/settings" asChild><Pressable accessibilityRole="button" accessibilityLabel="Settings" style={styles.settings}>
            <SymbolView name={{ ios: "gearshape", android: "settings", web: "settings" }} tintColor="#35644f" size={22} />
          </Pressable></Link>
        </View>
        <View style={styles.quickActions}>
          <Link href="/recipes/import" asChild><Pressable accessibilityRole="button" style={styles.primaryAction}><Text style={styles.primaryActionText}>Import recipe</Text></Pressable></Link>
          <Link href="/pantry?add=1" asChild><Pressable accessibilityRole="button" style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Add pantry ingredient</Text></Pressable></Link>
        </View>
      </View>

      {loading ? <ActivityIndicator accessibilityLabel="Loading your kitchen" color="#35644f" /> : null}
      {error ? <View style={styles.errorCard}>
        <Text accessibilityRole="alert" style={styles.error}>{home ? "Home could not be refreshed." : "Home could not load."}</Text>
        <Pressable accessibilityRole="button" onPress={() => setReload((value) => value + 1)} style={styles.textAction}><Text style={styles.linkText}>Try again</Text></Pressable>
      </View> : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionCopy}><Text style={styles.eyebrowAccent}>ON YOUR MEAL PLAN</Text><Text style={styles.sectionTitle}>What to cook today</Text></View>
          <Link href="/meal-planner" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.linkText}>Open meal plan →</Text></Pressable></Link>
        </View>
        {home === null ? <View style={styles.emptyCard}><Text style={styles.body}>{loading ? "Loading today’s meals…" : "Today’s plan is unavailable. Try again or open your meal plan."}</Text></View> :
          home.todayMeals.length === 0 ? <View style={styles.emptyCard}>
            <Text style={styles.body}>Nothing planned for today.</Text>
            <Link href="/meal-planner" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.linkText}>Plan a meal →</Text></Pressable></Link>
            {home.recipeCount === 0 ? <Link href="/recipes/import" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.linkText}>Import a recipe →</Text></Pressable></Link> : null}
          </View> : home.todayMeals.map((meal) => {
            const { recipe } = meal;
            if (!recipe) return <View key={meal.id} style={styles.recipeCard}><Text style={styles.recipeName}>Recipe unavailable</Text><Link href="/meal-planner" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.linkText}>Review meal plan →</Text></Pressable></Link></View>;
            return <View key={meal.id} style={styles.mealCard}>
              <Link href={{ pathname: "/recipes/[id]", params: { id: recipe.id } }} asChild>
                <Pressable accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  <RecipeCover recipe={recipe} token={session.token} style={styles.mealCover} />
                </Pressable>
              </Link>
              <View style={styles.mealCopy}>
                <Link href={{ pathname: "/recipes/[id]", params: { id: recipe.id } }} asChild>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`} style={styles.mealLink}>
                    <Text style={styles.recipeLabel}>{meal.mealSlot ? meal.mealSlot.toUpperCase() : "UNASSIGNED"}{recipe.timeMinutes ? ` · ${recipe.timeMinutes} MIN` : ""}</Text>
                    <Text style={styles.recipeName}>{recipe.name}</Text>
                    {meal.cookedMealId ? null : <Text style={styles.mealAvailability}>{availabilityLabel(recipe.availability)}</Text>}
                  </Pressable>
                </Link>
                <CookedMealAction recipeId={recipe.id} recipeName={recipe.name} session={session} initialCookedMealId={meal.cookedMealId}
                  plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }}
                  onPantryChange={() => setReload((value) => value + 1)} />
              </View>
            </View>;
          })}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionCopy}><Text style={styles.eyebrowAccent}>IDEAS BEYOND TODAY’S PLAN</Text><Text style={styles.sectionTitle}>Cook from your pantry</Text></View>
          <Link href="/recipes" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.linkText}>Browse recipes →</Text></Pressable></Link>
        </View>
        {home && !home.recommendations.length ? <View style={styles.emptyCard}><Text style={styles.body}>
          {home.hasOnlyPlannedMatches ? "Your pantry matches are already on today’s plan." :
            home.pantryCount === 0 ? "Add pantry ingredients to see recipe matches." :
            home.recipeCount === 0 ? "Add a recipe to see what you can make." :
            "No matches yet. Try adding more pantry ingredients."}
        </Text></View> : null}
        {home?.recommendations.map(({ recipe, coveredCount, total }) => <Link key={recipe.id} href={{ pathname: "/recipes/[id]", params: { id: recipe.id } }} asChild>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`} style={styles.recipeCard}>
            <RecipeCover recipe={recipe} token={session.token} />
            <View style={styles.recipeCopy}>
              <Text style={styles.recipeName}>{recipe.name}</Text>
              <Text style={styles.recipeAvailability}>{coveredCount}/{total} ingredients on hand</Text>
            </View>
          </Pressable>
        </Link>)}
      </View>

      <View style={styles.useSoon}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionCopy}><Text style={styles.eyebrowWarm}>PANTRY CHECK</Text><Text style={styles.sectionTitle}>Use soon</Text></View>
          <Link href="/pantry" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.linkText}>Open pantry →</Text></Pressable></Link>
        </View>
        <Text style={styles.hint}>Items expiring in the next three days, plus overdue items.</Text>
        {home && home.expiring.length === 0 ? <Text style={styles.body}>Nothing expiring soon.</Text> : null}
        {home?.expiring.map((item) => <View key={item.id} style={styles.expiringItem}>
          <Text style={styles.expiringName}>{item.quantity ? `${[item.quantity, item.unit].filter(Boolean).join(" ")} ` : ""}{item.name}</Text>
          <Text style={[styles.expiringDate, item.expiresOn && item.expiresOn < todayKey && styles.overdue]}>{item.expiresOn && item.expiresOn < todayKey ? "Expired" : "Expires"} {item.expiresOn ? dateLabel(item.expiresOn) : ""}</Text>
        </View>)}
      </View>

      <View style={styles.groceryCard}>
        <Text style={styles.eyebrow}>READY TO SHOP</Text>
        <Text style={styles.sectionTitle}>Grocery list</Text>
        <Text style={styles.body}>{home?.groceryList ? `${home.groceryList.itemCount} items · ${home.groceryList.name}` : error ? "List details unavailable" : "Build your next list"}</Text>
        <Link href="/grocery-list" asChild><Pressable accessibilityRole="button" style={styles.primaryAction}><Text style={styles.primaryActionText}>Open grocery list →</Text></Pressable></Link>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 26, padding: 18, paddingBottom: 44 },
  hero: { backgroundColor: "#f4f1e8", borderColor: "#e5e1d8", borderRadius: 18, borderWidth: 1, gap: 20, padding: 20 },
  heroHeading: { flexDirection: "row", gap: 12, justifyContent: "space-between" },
  heroCopy: { flex: 1, gap: 5 },
  eyebrow: { color: "#6b7d6e", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.5 },
  eyebrowAccent: { color: "#c5745a", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.2 },
  eyebrowWarm: { color: "#b46d53", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.2 },
  title: { color: "#24342b", fontFamily: serifFont, fontSize: 32, fontWeight: "700" },
  heroSummary: { color: "#526354", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  settings: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 24, borderWidth: 1, height: 44, justifyContent: "center", width: 44 },
  quickActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  primaryAction: { alignItems: "center", alignSelf: "flex-start", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 46, paddingHorizontal: 16 },
  primaryActionText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  secondaryAction: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#35644f", borderRadius: 10, borderWidth: 1, justifyContent: "center", minHeight: 46, paddingHorizontal: 14 },
  secondaryActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  section: { gap: 12 },
  sectionHeader: { borderBottomColor: "#dce3d7", borderBottomWidth: 1, flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between", paddingBottom: 12 },
  sectionCopy: { flex: 1, gap: 4, minWidth: 190 },
  sectionTitle: { color: "#24342b", fontFamily: serifFont, fontSize: 24, fontWeight: "700" },
  textAction: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  linkText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  emptyCard: { backgroundColor: "#ffffff", borderColor: "#e2e4da", borderRadius: 16, borderWidth: 1, gap: 3, padding: 16 },
  body: { color: "#526354", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  hint: { color: "#6f7a71", fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  recipeCard: { backgroundColor: "#ffffff", borderColor: "#e5e1d8", borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 12, minHeight: 98, padding: 12 },
  mealCard: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e5e1d8", borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 16, padding: 14 },
  mealCover: { height: 78, width: 104 },
  mealCopy: { flex: 1, gap: 10, minWidth: 0 },
  mealLink: { gap: 5 },
  mealAvailability: { color: "#285843", fontFamily: sansFont, fontSize: 13, fontWeight: "700", lineHeight: 18 },
  recipeCopy: { flex: 1, gap: 4, justifyContent: "center", minWidth: 0 },
  recipeLabel: { color: "#c5745a", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 0.7 },
  recipeName: { color: "#24342b", fontFamily: serifFont, fontSize: 18, fontWeight: "700" },
  recipeAvailability: { color: "#526354", fontFamily: sansFont, fontSize: 12, lineHeight: 17 },
  useSoon: { backgroundColor: "#fff8f2", borderColor: "#ecd8c8", borderRadius: 18, borderWidth: 1, gap: 10, padding: 18 },
  expiringItem: { backgroundColor: "#ffffff", borderColor: "#f0dfd2", borderRadius: 12, borderWidth: 1, gap: 4, padding: 12 },
  expiringName: { color: "#24342b", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  expiringDate: { color: "#946326", fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  overdue: { color: "#9b4f40" },
  groceryCard: { backgroundColor: "#edf4eb", borderColor: "#d7e3d7", borderRadius: 18, borderWidth: 1, gap: 10, padding: 18 },
  errorCard: { backgroundColor: "#fff3f1", borderColor: "#f1c7bd", borderRadius: 14, borderWidth: 1, gap: 5, padding: 14 },
  error: { color: "#9b4f40", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
