import { Link, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { isGroceryListsResponse, type GroceryListSummary } from "@/grocery/list";
import { currentWeekStart, isWeeklyPlanResponse } from "@/meal-planner/plan";
import { isPantryRecipeRecommendationsResponse, type PantryRecipeRecommendation } from "@/recipes/recommendations";
import { sansFont, serifFont } from "@/theme/typography";

type Discovery = { pantryCount: number; recipeCount: number; recommendations: PantryRecipeRecommendation[] };

const guideSteps = [
  { title: "Import a recipe", detail: "Start with a link, photo, or text. Review the recipe before saving it.", action: "Import recipe", href: "/recipes/import" },
  { title: "Add what you have", detail: "Add pantry items one by one, or import a grocery photo and review the suggested items.", action: "Open pantry", href: "/pantry" },
  { title: "Plan a meal", detail: "Choose a day and meal, pick a recipe, then save your week.", action: "Open meal plan", href: "/meal-planner" },
  { title: "Make a grocery list", detail: "Create a list, add ingredients from recipes or your pantry, and check items off as you shop.", action: "Open grocery list", href: "/grocery-list" },
] as const;

function guideKey(userId: string) { return `pantry.mobile.first-use-guide.v1.${userId}`; }

async function readGuideStep(userId: string): Promise<number> {
  const value = Platform.OS === "web"
    ? window.localStorage.getItem(guideKey(userId))
    : await SecureStore.getItemAsync(guideKey(userId));
  const step = Number(value);
  return value !== null && Number.isInteger(step) && step >= 0 && step <= guideSteps.length ? step : 0;
}

async function saveGuideStep(userId: string, step: number) {
  if (Platform.OS === "web") window.localStorage.setItem(guideKey(userId), String(step));
  else await SecureStore.setItemAsync(guideKey(userId), String(step));
}

export default function HomeScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [discovery, setDiscovery] = useState<Discovery | null>(() => peekJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token));
  const [plannedMeals, setPlannedMeals] = useState<number | null>(() => peekJson(`/api/weekly-plans/${currentWeekStart()}`, isWeeklyPlanResponse, session.token)?.plan?.meals.length ?? null);
  const [recentList, setRecentList] = useState<GroceryListSummary | null>(() => peekJson("/api/grocery-lists", isGroceryListsResponse, session.token)?.lists[0] ?? null);
  const [loading, setLoading] = useState(() => !peekJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token));
  const [error, setError] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const lastReloadRef = useRef(0);
  const [guideStep, setGuideStep] = useState<number | null>(null);
  const guideStepRef = useRef<number | null>(null);
  const guideActionStepRef = useRef<number | null>(null);
  const [guideError, setGuideError] = useState<string | null>(null);
  const guideBusyRef = useRef(false);

  useEffect(() => {
    let active = true;
    void readGuideStep(session.user.id).then(
      (step) => { if (active) { guideStepRef.current = step; setGuideStep(step); } },
      () => { if (active) { setGuideStep(0); setGuideError("Guide progress could not be loaded on this device."); } },
    );
    return () => { active = false; };
  }, [session.user.id]);

  const changeGuideStep = useCallback(async (step: number) => {
    if (guideBusyRef.current) return;
    guideBusyRef.current = true;
    guideStepRef.current = step;
    setGuideStep(step);
    setGuideError(null);
    try {
      await saveGuideStep(session.user.id, step);
    } catch {
      setGuideError("Guide progress could not be saved on this device.");
    } finally {
      guideBusyRef.current = false;
    }
  }, [session.user.id]);

  useFocusEffect(useCallback(() => {
    const force = lastReloadRef.current !== reload;
    lastReloadRef.current = reload;
    let active = true;
    setLoading(!peekJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token));
    setError(null);
    setSummaryError(null);
    const week = currentWeekStart();
    void Promise.allSettled([
      getJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token, force),
      getJson(`/api/weekly-plans/${week}`, isWeeklyPlanResponse, session.token, force),
      getJson("/api/grocery-lists", isGroceryListsResponse, session.token, force),
    ]).then(([discoveryResult, planResult, listsResult]) => {
      if (!active) return;
      const failures = [discoveryResult, planResult, listsResult].filter((result) => result.status === "rejected");
      if (failures.some((result) => result.status === "rejected" && result.reason instanceof ApiError && result.reason.status === 401)) {
        clearSession();
        return;
      }
      if (discoveryResult.status === "fulfilled") setDiscovery(discoveryResult.value);
      else {
        setError(discoveryResult.reason instanceof Error ? discoveryResult.reason.message : "Unable to find recipe matches.");
      }
      if (planResult.status === "fulfilled") setPlannedMeals(planResult.value.plan?.meals.length ?? 0);
      if (listsResult.status === "fulfilled") setRecentList(listsResult.value.lists[0] ?? null);
      const activeStep = guideStepRef.current;
      if (discoveryResult.status === "fulfilled" && activeStep !== null && guideActionStepRef.current === activeStep) {
        const completed = [
          discoveryResult.value.recipeCount > 0,
          discoveryResult.value.pantryCount > 0,
          planResult.status === "fulfilled" && (planResult.value.plan?.meals.length ?? 0) > 0,
          listsResult.status === "fulfilled" && listsResult.value.lists.length > 0,
        ];
        if (completed[activeStep]) {
          guideActionStepRef.current = null;
          void changeGuideStep(activeStep + 1);
        }
      }
      if (planResult.status === "rejected" || listsResult.status === "rejected") {
        setSummaryError("Some plan or grocery details could not load.");
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [changeGuideStep, clearSession, reload, session.token]));

  const matches = discovery?.recommendations.slice(0, 3) ?? [];
  const featured = matches[0];
  const moreMatches = matches.slice(1);
  const pantryCount = discovery?.pantryCount ?? 0;
  const recipeCount = discovery?.recipeCount ?? 0;

  return <SafeAreaView edges={["left", "right"]} style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.pageHeading}>
        <View style={styles.pageHeadingCopy}>
          <Text style={styles.title}>Your kitchen</Text>
          {discovery ? <Text style={styles.statusText}>{pantryCount} pantry {pantryCount === 1 ? "item" : "items"} · {recipeCount} {recipeCount === 1 ? "recipe" : "recipes"}</Text> : null}
        </View>
        <Link href="/settings" asChild><Pressable accessibilityRole="button" accessibilityLabel="Settings" style={styles.settings}><SymbolView name={{ ios: "gearshape", android: "settings", web: "settings" }} tintColor="#35644f" size={22} /></Pressable></Link>
      </View>

      {guideStep !== null && guideStep < guideSteps.length ? <View style={styles.guideCard}>
        <Text style={styles.guideKicker}>GETTING STARTED · STEP {guideStep + 1} OF {guideSteps.length}</Text>
        <Text style={styles.guideTitle}>{guideSteps[guideStep].title}</Text>
        <Text style={styles.body}>{guideSteps[guideStep].detail}</Text>
        <Link href={guideSteps[guideStep].href} asChild><Pressable accessibilityRole="button" onPress={() => { guideActionStepRef.current = guideStep; }} style={styles.primary}>
          <Text style={styles.primaryText}>{guideSteps[guideStep].action}</Text><Text style={styles.primaryArrow}>→</Text>
        </Pressable></Link>
        <View style={styles.guideControls}>
          {guideStep > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Previous guide step" onPress={() => { guideActionStepRef.current = null; void changeGuideStep(guideStep - 1); }} style={styles.textAction}><Text style={styles.actionText}>← Back</Text></Pressable> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={guideStep === guideSteps.length - 1 ? "Finish guide" : "Next guide step"}
            onPress={() => { guideActionStepRef.current = null; void changeGuideStep(guideStep + 1); }} style={styles.textAction}><Text style={styles.actionText}>{guideStep === guideSteps.length - 1 ? "Finish" : "Next step"} →</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Skip guide" onPress={() => { guideActionStepRef.current = null; void changeGuideStep(guideSteps.length); }} style={styles.textAction}><Text style={styles.guideSkip}>Skip</Text></Pressable>
        </View>
      </View> : guideStep === guideSteps.length ? <Pressable accessibilityRole="button" onPress={() => void changeGuideStep(0)} style={styles.textAction}>
        <Text style={styles.actionText}>Review getting started</Text>
      </Pressable> : null}
      {guideError ? <Text accessibilityRole="alert" style={styles.error}>{guideError}</Text> : null}

      {loading ? <ActivityIndicator accessibilityLabel="Loading your kitchen" color="#35644f" style={styles.loader} /> : null}
      {error ? <View style={styles.card}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => setReload((value) => value + 1)} style={styles.textAction}><Text style={styles.actionText}>Try again</Text></Pressable>
      </View> : null}
      {summaryError ? <View style={styles.card}>
        <Text accessibilityRole="alert" style={styles.error}>{summaryError}</Text>
        <Pressable accessibilityRole="button" onPress={() => setReload((value) => value + 1)} style={styles.textAction}><Text style={styles.actionText}>Try again</Text></Pressable>
      </View> : null}

      {guideStep === guideSteps.length && discovery && pantryCount === 0 ? <View style={styles.setupCard}>
        <View style={styles.setupHeading}>
          <View style={styles.setupIcon}><SymbolView name={{ ios: "tray.full", android: "kitchen", web: "kitchen" }} tintColor="#35644f" size={23} /></View>
          <View style={styles.setupHeadingCopy}>
            <Text style={styles.kicker}>YOUR FIRST STEP</Text>
            <Text style={styles.sectionTitle}>Stock your pantry</Text>
          </View>
        </View>
        <Text style={styles.body}>See what you can cook with what you have.</Text>
        <Link href="/pantry" asChild><Pressable accessibilityRole="button" style={styles.primary}><Text style={styles.primaryText}>Add ingredients</Text><Text style={styles.primaryArrow}>→</Text></Pressable></Link>
        <Text style={styles.hint}>Add items or import a photo.</Text>
      </View> : null}

      {guideStep === guideSteps.length && discovery && pantryCount > 0 && recipeCount === 0 ? <View style={styles.setupCard}>
        <View style={styles.setupHeading}>
          <View style={styles.setupIcon}><SymbolView name={{ ios: "book.closed", android: "menu_book", web: "menu_book" }} tintColor="#35644f" size={23} /></View>
          <View style={styles.setupHeadingCopy}>
            <Text style={styles.kicker}>NEXT STEP</Text>
            <Text style={styles.sectionTitle}>Add your recipes</Text>
          </View>
        </View>
        <Text style={styles.body}>See which recipes fit your pantry.</Text>
        <Link href="/recipes/import" asChild><Pressable accessibilityRole="button" style={styles.primary}><Text style={styles.primaryText}>Import recipe</Text><Text style={styles.primaryArrow}>→</Text></Pressable></Link>
        <Link href="/recipes/new" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.actionText}>Create one instead</Text></Pressable></Link>
      </View> : null}

      {discovery && pantryCount > 0 && recipeCount > 0 ? <View style={styles.section}>
        {featured ? <Link href={{ pathname: "/recipes/[id]", params: { id: featured.recipeId } }} asChild>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${featured.name}, ${featured.pantryCoveredNames.length} of ${featured.total} ingredients in pantry`} style={styles.featuredCard}>
            <View style={styles.featuredTop}>
              <Text style={styles.featuredEyebrow}>PICKED FROM YOUR PANTRY</Text>
              <SymbolView name={{ ios: "sparkles", android: "auto_awesome", web: "auto_awesome" }} tintColor="#d8eacb" size={21} />
            </View>
            <Text style={styles.featuredName}>{featured.name}</Text>
            <Text style={styles.featuredCoverage}>{featured.pantryCoveredNames.length} of {featured.total} ingredients on hand{featured.tentativePantryNames?.length ? " · check amounts" : ""}</Text>
            <View style={styles.featuredTrack}><View style={[styles.featuredFill, { width: `${featured.total > 0 ? Math.min(100, Math.round(featured.pantryCoveredNames.length / featured.total * 100)) : 0}%` }]} /></View>
            <View style={styles.featuredBottom}>
              <Text style={styles.featuredMissing}>{featured.missingNames.length ? `Need ${featured.missingNames.slice(0, 2).join(", ")}${featured.missingNames.length > 2 ? ` +${featured.missingNames.length - 2}` : ""}` : "All ingredients appear on hand"}</Text>
              <Text style={styles.featuredAction}>View recipe  →</Text>
            </View>
          </Pressable>
        </Link> : <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No matches yet</Text>
          <Text style={styles.body}>Try adding more ingredients.</Text>
          <Link href="/pantry" asChild><Pressable accessibilityRole="button" style={styles.textAction}><Text style={styles.actionText}>Open pantry →</Text></Pressable></Link>
        </View>}
        {moreMatches.length ? <View style={styles.moreSection}>
          <View style={styles.moreHeading}>
            <Text style={styles.moreTitle}>More ideas</Text>
            <Link href="/recipes" asChild><Pressable accessibilityRole="button" accessibilityLabel="Browse all recipes" style={styles.browseAction}><Text style={styles.browseText}>See all</Text></Pressable></Link>
          </View>
          {moreMatches.map((item) => <Link key={item.recipeId} href={{ pathname: "/recipes/[id]", params: { id: item.recipeId } }} asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}, ${item.pantryCoveredNames.length} of ${item.total} ingredients in pantry`} style={styles.moreMatch}>
              <Text style={styles.moreMatchName}>{item.name}</Text>
              <Text style={styles.moreMatchCount}>{item.pantryCoveredNames.length}/{item.total} on hand</Text>
              <Text style={styles.matchChevron}>›</Text>
            </Pressable>
          </Link>)}
        </View> : <Link href="/recipes" asChild><Pressable accessibilityRole="button" accessibilityLabel="Browse all recipes" style={styles.textAction}><Text style={styles.actionText}>Browse recipes →</Text></Pressable></Link>}
      </View> : null}

      {discovery ? <View style={styles.nextSteps}>
        <Text style={styles.nextTitle}>Plan & shop</Text>
        <Link href="/meal-planner" asChild><Pressable accessibilityRole="button" style={styles.step}>
          <View style={[styles.stepIcon, styles.planIcon]}><SymbolView name={{ ios: "calendar", android: "calendar_month", web: "calendar_month" }} tintColor="#35644f" size={22} /></View>
          <View style={styles.stepCopy}>
            <Text style={styles.stepTitle}>Meal plan</Text>
            <Text style={styles.stepDetail}>{plannedMeals ? `${plannedMeals} ${plannedMeals === 1 ? "meal" : "meals"} this week` : "Pick a day to cook"}</Text>
          </View>
          <Text style={styles.stepChevron}>›</Text>
        </Pressable></Link>
        <Link href="/grocery-list" asChild><Pressable accessibilityRole="button" style={styles.step}>
          <View style={[styles.stepIcon, styles.shopIcon]}><SymbolView name={{ ios: "cart", android: "shopping_cart", web: "shopping_cart" }} tintColor="#a05b37" size={22} /></View>
          <View style={styles.stepCopy}>
            <Text style={styles.stepTitle}>Grocery list</Text>
            <Text style={styles.stepDetail}>{recentList ? `${recentList.itemCount} ${recentList.itemCount === 1 ? "item" : "items"} · ${recentList.name}` : "Build your next list"}</Text>
          </View>
          <Text style={styles.stepChevron}>›</Text>
        </Pressable></Link>
      </View> : null}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 18, padding: 18, paddingBottom: 44 },
  pageHeading: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between", paddingHorizontal: 2, paddingTop: 2 },
  pageHeadingCopy: { flex: 1, gap: 3 },
  title: { color: "#244c38", fontFamily: serifFont, fontSize: 30, fontWeight: "700" },
  statusText: { color: "#526354", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  settings: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 24, borderWidth: 1, justifyContent: "center", minHeight: 44, minWidth: 44 },
  loader: { marginVertical: 20 },
  setupCard: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 18, borderWidth: 1, gap: 14, padding: 18 },
  guideCard: { backgroundColor: "#edf3e9", borderColor: "#c7d9c7", borderRadius: 18, borderWidth: 1, gap: 12, padding: 18 },
  guideKicker: { color: "#526354", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  guideTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 24, fontWeight: "700" },
  guideControls: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 16 },
  guideSkip: { color: "#526354", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  setupHeading: { alignItems: "center", flexDirection: "row", gap: 12 },
  setupIcon: { alignItems: "center", backgroundColor: "#edf3e9", borderRadius: 13, height: 48, justifyContent: "center", width: 48 },
  setupHeadingCopy: { flex: 1, gap: 3 },
  kicker: { color: "#6b7d6e", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.2 },
  section: { gap: 12 },
  sectionTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 23, fontWeight: "700", lineHeight: 28 },
  body: { color: "#465a4d", fontFamily: sansFont, fontSize: 15, lineHeight: 22 },
  hint: { color: "#66786b", fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  primary: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 11, flexDirection: "row", justifyContent: "space-between", minHeight: 50, paddingHorizontal: 16 },
  primaryText: { color: "#ffffff", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  primaryArrow: { color: "#ffffff", fontFamily: sansFont, fontSize: 20 },
  textAction: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44, paddingHorizontal: 3 },
  actionText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  browseAction: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 3 },
  browseText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  featuredCard: { backgroundColor: "#244c38", borderRadius: 18, gap: 10, padding: 18 },
  featuredTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  featuredEyebrow: { color: "#d8eacb", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.2 },
  featuredName: { color: "#ffffff", fontFamily: serifFont, fontSize: 27, fontWeight: "700", lineHeight: 32 },
  featuredCoverage: { color: "#e6f1e2", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  featuredTrack: { backgroundColor: "#577965", borderRadius: 4, height: 6, overflow: "hidden" },
  featuredFill: { backgroundColor: "#bfe1a4", borderRadius: 4, height: 6 },
  featuredBottom: { alignItems: "flex-start", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  featuredMissing: { color: "#e6f1e2", flexShrink: 1, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  featuredAction: { color: "#ffffff", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  moreSection: { gap: 8 },
  moreHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  moreTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  moreMatch: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 13, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 62, paddingHorizontal: 14, paddingVertical: 10 },
  moreMatchName: { color: "#244c38", flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  moreMatchCount: { color: "#526354", fontFamily: sansFont, fontSize: 13 },
  matchChevron: { color: "#35644f", fontFamily: sansFont, fontSize: 25, lineHeight: 25 },
  card: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 14, borderWidth: 1, gap: 8, padding: 14 },
  emptyCard: { backgroundColor: "#edf3e9", borderRadius: 14, gap: 3, padding: 16 },
  emptyTitle: { color: "#244c38", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  nextSteps: { gap: 9 },
  nextTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 21, fontWeight: "700", marginBottom: 2 },
  step: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 15, borderWidth: 1, flexDirection: "row", gap: 12, minHeight: 72, padding: 12 },
  stepIcon: { alignItems: "center", borderRadius: 11, height: 44, justifyContent: "center", width: 44 },
  planIcon: { backgroundColor: "#edf3e9" },
  shopIcon: { backgroundColor: "#f8eee7" },
  stepCopy: { flex: 1, gap: 3, minWidth: 0 },
  stepTitle: { color: "#244c38", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  stepDetail: { color: "#526354", fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  stepChevron: { color: "#35644f", fontFamily: sansFont, fontSize: 25 },
});
