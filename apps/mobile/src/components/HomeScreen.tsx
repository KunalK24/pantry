import { foodArtFor, shelfArt, unknownFoodArt, type FoodArtName } from "@pantry/shared/food-art";
import type { FriendRecipeSummary } from "@pantry/shared/friends";
import { emptyIdeas, isHomeResponse, pantryIdeas, splitExpiring, todayPlan, type HomeResponse } from "@pantry/shared/home";
import type { PantryItem } from "@pantry/shared/pantry";
import type { RecipeSummary } from "@pantry/shared/recipe";
import type { HomeSimpleMeal } from "@pantry/shared/simple-meal";
import { assumedStaplesText } from "@pantry/shared/staples";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CookedMealAction from "@/components/CookedMealAction";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import ExpiryReminderCard from "@/components/reminders/ExpiryReminderCard";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { FoodRow, Plank } from "@/components/Shelf";
import { hasPendingPlanSave, planSavesFinished } from "@/meal-planner/pending-save";
import { friendsRecipesHref } from "@/navigation/friends";
import { recipeIdeasHref } from "@/navigation/recipe-ideas";
import { localDateKey } from "@/recipes/cooking";
import { colors, shelfTones, type ShelfTone } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

function shortDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

function slotLabel(slot: string | null) {
  return slot ? slot[0].toUpperCase() + slot.slice(1) : "Today";
}

/** One of today's meals that has no recipe. Tapping it opens today in the planner, where it can be changed. */
function SimpleMealCard({ meal, session, onOpen, onPantryChange }: { meal: HomeSimpleMeal; session: Session; onOpen: () => void; onPantryChange: () => void }) {
  const { id, name, mealSlot, cookedMealId, ingredients, availability } = meal;
  return <View style={styles.idea}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name} in your meal plan`} onPress={onOpen} style={({ pressed }) => [styles.mealMain, pressed && styles.pressed]}>
      <View style={styles.ideaClip}><RecipeCover recipe={{ id: name, name, imageUrl: null }} token={session.token} style={styles.ideaCover} /></View>
      <View style={styles.ideaCopy}>
        <View style={styles.ideaHeading}>
          <Text style={styles.ideaFrom}>{slotLabel(mealSlot)}</Text>
          <Text numberOfLines={2} style={styles.ideaName}>{name}</Text>
        </View>
        {cookedMealId || !availability.total ? null : <Text style={styles.body}>{availability.available} of {availability.total} on hand</Text>}
      </View>
    </Pressable>
    <View style={styles.mealAction}>
      <CookedMealAction hasNothingToCheck={ingredients.length === 0} initialCookedMealId={cookedMealId} name={name} onPantryChange={onPantryChange} session={session} simpleMealId={id} />
    </View>
  </View>;
}

function openPlannerDay(day: number) {
  router.navigate({ pathname: "/meal-planner", params: { day: `${day}:${Date.now()}` } });
}

const ideasNext = {
  recipes: { label: "Browse recipes", open: () => router.navigate("/recipes") },
  bank: { label: "See recipe ideas", open: () => router.navigate(recipeIdeasHref()) },
  pantry: { label: "Add ingredients", open: () => router.navigate("/pantry") },
};

function SmallButton({ label, accessibilityLabel, isOnDark = false, onPress }: { label: string; accessibilityLabel?: string; isOnDark?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [styles.smallButton, isOnDark && styles.smallButtonOnDark, pressed && styles.pressed]}>
    <Text style={[styles.smallButtonText, isOnDark && styles.smallButtonTextOnDark]}>{label}</Text>
  </Pressable>;
}

/** A section with nothing to list yet, on a coloured shelf. */
function EmptyPanel({ title, body, tone, foods, action, onAction }: { title: string; body: string; tone: ShelfTone; foods: readonly FoodArtName[]; action: string; onAction: () => void }) {
  const { wall, text, isDark } = shelfTones[tone];
  return <View style={[styles.panel, { backgroundColor: wall }]}>
    <View style={styles.panelRow}>
      <View style={styles.panelCopy}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: text }]}>{title}</Text>
        <Text style={[styles.panelBody, { color: text }]}>{body}</Text>
        <View style={styles.panelAction}><SmallButton label={action} isOnDark={isDark} onPress={onAction} /></View>
      </View>
      <FoodRow foods={foods} height={84} width={118} />
    </View>
    <Plank thickness={8} />
  </View>;
}

/** A section with recipe cards standing side by side on its coloured shelf. Drawings follow the last card, so one card is not alone. */
function CardPanel({ title, tone, foods, action, actionLabel, onAction, children }: {
  title: string; tone: ShelfTone; foods: readonly FoodArtName[]; action: string; actionLabel: string; onAction: () => void; children: ReactNode;
}) {
  const { wall, text, isDark } = shelfTones[tone];
  return <View style={[styles.panel, { backgroundColor: wall }]}>
    <View style={styles.panelHeader}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, styles.sectionHeading, { color: text }]}>{title}</Text>
      <SmallButton label={action} accessibilityLabel={actionLabel} isOnDark={isDark} onPress={onAction} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.standing}>
      {children}
      <View style={styles.standingFood}><FoodRow foods={foods} height={92} width={112} /></View>
    </ScrollView>
    <Plank thickness={8} />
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

/** A friend's recipe on a shelf. */
function FriendIdea({ recipe, token }: { recipe: FriendRecipeSummary; token: string }) {
  const { available, isReady, total, assumed } = recipe.availability;
  const onHand = isReady ? "Ready to cook" : total > 0 ? `${available} of ${total} on hand` : null;
  return <Pressable onPress={() => router.push({ pathname: "/friends/recipes/[id]", params: { id: recipe.id } })} accessibilityRole="button"
    accessibilityLabel={[`Open ${recipe.name}`, `shared by ${recipe.owner.name}`, onHand, assumedStaplesText(assumed)].filter(Boolean).join(", ")}
    style={({ pressed }) => [styles.idea, pressed && styles.pressed]}>
    <View style={styles.ideaClip}><RecipeCover recipe={recipe} token={token} style={styles.ideaCover} /></View>
    <View style={styles.ideaCopy}>
      <View style={styles.ideaHeading}>
        <Text numberOfLines={1} style={styles.ideaFrom}>Shared by {recipe.owner.name}</Text>
        <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
      </View>
      {onHand ? <Text style={isReady ? styles.ready : styles.body}>{onHand}</Text> : null}
      {assumed ? <Text style={styles.assumed}>{assumedStaplesText(assumed)}</Text> : null}
    </View>
  </Pressable>;
}

/** A recipe from Pantry's own collection on a shelf. */
function BankIdea({ recipe, token }: { recipe: RecipeSummary; token: string }) {
  const { available, isReady, total, assumed } = recipe.availability;
  const onHand = isReady ? "Ready to cook" : `${available} of ${total} on hand`;
  return <Pressable onPress={() => router.push({ pathname: "/recipe-ideas/[id]", params: { id: recipe.id } })} accessibilityRole="button"
    accessibilityLabel={[`Open ${recipe.name}`, "recipe idea", onHand, assumedStaplesText(assumed)].filter(Boolean).join(", ")}
    style={({ pressed }) => [styles.idea, pressed && styles.pressed]}>
    <View style={styles.ideaClip}><RecipeCover recipe={recipe} token={token} style={styles.ideaCover} /></View>
    <View style={styles.ideaCopy}>
      <View style={styles.ideaHeading}>
        <Text numberOfLines={1} style={styles.ideaFrom}>Recipe idea</Text>
        <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
      </View>
      <Text style={isReady ? styles.ready : styles.body}>{onHand}</Text>
      {assumed ? <Text style={styles.assumed}>{assumedStaplesText(assumed)}</Text> : null}
    </View>
  </Pressable>;
}

/** The last part of Home: what friends shared this week, or how to add the first friend. With nothing new it stays away. */
function FriendsSection({ friends, token }: { friends: HomeResponse["friends"]; token: string }) {
  if (friends && !friends.hasFriends) {
    return <EmptyPanel title="Friends" body="Swap recipes with people you know. They only see the ones you share." tone="friends" foods={["cookies", "jar"]} action="Add a friend" onAction={() => router.push("/friends/new")} />;
  }
  return friends?.recipes.length ? <CardPanel title="New from friends" tone="friends" foods={["cookies", "jar"]} action="See all" actionLabel="See all recipes from friends" onAction={() => router.navigate(friendsRecipesHref())}>
    {friends.recipes.map((recipe) => <FriendIdea key={recipe.id} recipe={recipe} token={token} />)}
  </CardPanel> : null;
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
  const isReturning = useRef(false);

  // The pantry may have changed on the website while the app was in the background.
  useEffect(() => {
    let wasInBackground = false;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") wasInBackground = true;
      if (state !== "active" || !wasInBackground) return;
      wasInBackground = false;
      isReturning.current = true;
      setReload((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);

  useFocusEffect(useCallback(() => {
    const force = lastReload.current !== reload;
    lastReload.current = reload;
    // Nobody asked for this refresh, so if it fails the screen stays as it was.
    const isQuiet = isReturning.current && peekJson(path, isHomeResponse, session.token) !== null;
    isReturning.current = false;
    let active = true;
    setLoading(true);
    setError(false);
    // A change elsewhere clears the cache. Show loading then, not meals that may have been removed.
    if (!force && (hasPendingPlanSave() || !peekJson(path, isHomeResponse, session.token))) setHome(null);
    planSavesFinished().then(() => getJson(path, isHomeResponse, session.token, force)).then((result) => {
      if (!active) return;
      setHome(result);
      setLoading(false);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      if (!isQuiet) setError(true);
      setLoading(false);
    });
    return () => { active = false; };
  }, [clearSession, path, reload, session.token]));

  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";
  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(now);

  const today = home ? todayPlan(home) : [];
  // With nothing to plan yet, the first step is a recipe.
  const needsRecipe = home !== null && home.recipeCount === 0 && today.length === 0;
  const ideas = home ? pantryIdeas(home) : { own: [], friends: [], bank: [] };
  const hasIdeas = ideas.own.length + ideas.friends.length + ideas.bank.length > 0;
  const noIdeas = home && !hasIdeas ? emptyIdeas(home) : null;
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

      {home && today.length === 0 ? <EmptyPanel title="Today" tone="today" foods={["bowl", "carrots"]}
        body={needsRecipe ? "Nothing planned yet. Import a recipe, then plan when to cook it." : "Nothing planned yet. Pick something to cook."}
        action={needsRecipe ? "Import a recipe" : "Plan a meal"} onAction={() => needsRecipe ? router.push("/recipes/import") : openPlannerDay(todayOffset)} />
      : home === null ? (loading ? <ActivityIndicator accessibilityLabel="Loading today’s meals" color={colors.primary} style={styles.loader} /> : null)
      : <CardPanel title="Today" tone="today" foods={["bowl", "carrots"]} action="Plan" actionLabel="Open today in your meal plan" onAction={() => openPlannerDay(todayOffset)}>
        {today.map((meal) => {
          if (meal.simple) return <SimpleMealCard key={meal.id} meal={meal.simple} session={session} onOpen={() => openPlannerDay(todayOffset)} onPantryChange={() => setReload((value) => value + 1)} />;
          const { recipe } = meal;
          if (!recipe) return <View key={meal.id} style={[styles.idea, styles.missingMeal]}>
            <Text style={styles.body}>A planned recipe is no longer available. Tap Plan to choose another.</Text>
          </View>;
          return <View key={meal.id} style={styles.idea}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.name}`}
              onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: recipe.id } })} style={({ pressed }) => [styles.mealMain, pressed && styles.pressed]}>
              <View style={styles.ideaClip}><RecipeCover recipe={recipe} token={session.token} style={styles.ideaCover} /></View>
              <View style={styles.ideaCopy}>
                <View style={styles.ideaHeading}>
                  <Text style={styles.ideaFrom}>{slotLabel(meal.mealSlot)}{recipe.timeMinutes ? ` · ${recipe.timeMinutes} min` : ""}</Text>
                  <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
                </View>
                {meal.cookedMealId ? null : recipe.availability.isReady ? <Text style={styles.ready}>Ready to cook</Text> :
                  recipe.availability.total > 0 ? <Text style={styles.body}>{recipe.availability.available} of {recipe.availability.total} on hand</Text> : null}
                {!meal.cookedMealId && recipe.availability.assumed ? <Text style={styles.assumed}>{assumedStaplesText(recipe.availability.assumed)}</Text> : null}
              </View>
            </Pressable>
            <View style={styles.mealAction}>
              <CookedMealAction recipeId={recipe.id} name={recipe.name} session={session} initialCookedMealId={meal.cookedMealId}
                plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }}
                onPantryChange={() => setReload((value) => value + 1)} />
            </View>
          </View>;
        })}
      </CardPanel>}

      {useSoon.length + expired.length > 0 ? <View style={styles.expiryRow}>
        {useSoon.length > 0 ? <ExpiryShelf title="Use soon" items={useSoon} paired={expired.length > 0} todayKey={todayKey} /> : null}
        {expired.length > 0 ? <ExpiryShelf expired title="Expired" items={expired} paired={useSoon.length > 0} todayKey={todayKey} /> : null}
      </View> : null}

      {home && home.pantryCount > 0 ? <ExpiryReminderCard userId={session.user.id} /> : null}

      {hasIdeas ? <CardPanel title="Cook from your pantry" tone="recipes" foods={["pasta", "oil"]} action="Recipes" actionLabel="Browse all recipes" onAction={() => router.navigate("/recipes")}>
          {ideas.own.map(({ recipe, coveredCount, total }) =>
            <Pressable key={recipe.id} onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: recipe.id } })} accessibilityRole="button" accessibilityLabel={[`Open ${recipe.name}`, `${coveredCount} of ${total} ingredients on hand`, assumedStaplesText(recipe.availability.assumed)].filter(Boolean).join(", ")}
              style={({ pressed }) => [styles.idea, pressed && styles.pressed]}>
              <View style={styles.ideaClip}><RecipeCover recipe={recipe} token={session.token} style={styles.ideaCover} /></View>
              <View style={styles.ideaCopy}>
                <Text numberOfLines={2} style={styles.ideaName}>{recipe.name}</Text>
                <Text style={recipe.availability.isReady ? styles.ready : styles.body}>{recipe.availability.isReady ? "Ready to cook" : `${coveredCount} of ${total} on hand`}</Text>
                {recipe.availability.assumed ? <Text style={styles.assumed}>{assumedStaplesText(recipe.availability.assumed)}</Text> : null}
              </View>
            </Pressable>)}
          {ideas.friends.map((recipe) => <FriendIdea key={recipe.id} recipe={recipe} token={session.token} />)}
          {ideas.bank.map((recipe) => <BankIdea key={recipe.id} recipe={recipe} token={session.token} />)}
      </CardPanel> : noIdeas ? <EmptyPanel title="Cook from your pantry" body={noIdeas.message} tone="recipes" foods={["pasta", "oil"]} action={ideasNext[noIdeas.next].label} onAction={ideasNext[noIdeas.next].open} /> : null}

      <Pressable onPress={() => router.push("/grocery-list")} accessibilityRole="button" style={({ pressed }) => [styles.panel, styles.groceries, pressed && styles.pressed]}>
        <View style={styles.panelRow}>
          <View style={styles.panelCopy}>
            <Text numberOfLines={2} style={styles.sectionTitle}>{home?.groceryList ? home.groceryList.name : "Groceries"}</Text>
            <Text style={styles.panelBody}>{home?.groceryList ? home.groceryList.savedToBuyCount ? `${home.groceryList.savedToBuyCount} to buy` : "Nothing left to buy" : "Start a shopping list"}</Text>
          </View>
          <FoodRow foods={["greens", "milk", "apple"]} height={72} width={150} />
        </View>
        <Plank thickness={8} />
      </Pressable>

      {home ? <FriendsSection friends={home.friends} token={session.token} /> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 28, paddingHorizontal: 20, paddingTop: 22 },
  pressed: { opacity: 0.7 },
  loader: { paddingVertical: 20 },
  sectionTitle: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  sectionHeading: { flexShrink: 1 },
  body: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  ready: { alignSelf: "flex-start", backgroundColor: colors.mustard, borderRadius: 11, color: colors.text, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 9, paddingVertical: 4 },
  assumed: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, lineHeight: 17 },
  smallButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 16 },
  smallButtonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  smallButtonOnDark: { backgroundColor: colors.mustard },
  smallButtonTextOnDark: { color: colors.text },
  panelAction: { flexDirection: "row", marginTop: 10 },
  panelHeader: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between", paddingBottom: 14, paddingHorizontal: 18, paddingTop: 16 },
  standing: { flexGrow: 1, gap: 12, paddingHorizontal: 18 },
  standingFood: { alignItems: "center", flexGrow: 1, justifyContent: "flex-end" },
  mealMain: { flexGrow: 1 },
  mealAction: { alignItems: "center", paddingBottom: 12, paddingHorizontal: 8 },
  missingMeal: { justifyContent: "center", padding: 14 },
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
  // Flat at the bottom, because it stands on the plank.
  idea: { backgroundColor: colors.recipeCard, borderTopLeftRadius: 20, borderTopRightRadius: 20, width: 180 },
  // The cream frame keeps a cover apart from a wall of the same colour.
  ideaClip: { borderTopLeftRadius: 16, borderTopRightRadius: 16, marginHorizontal: 4, marginTop: 4, overflow: "hidden" },
  ideaCover: { borderRadius: 0, height: 118, width: 172 },
  ideaCopy: { flexGrow: 1, gap: 8, justifyContent: "space-between", padding: 12 },
  ideaHeading: { gap: 2 },
  ideaFrom: { color: colors.accent, fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  ideaName: { color: colors.text, fontFamily: serifFont, fontSize: 17, fontWeight: "700", lineHeight: 21 },
  panel: { borderRadius: 24, overflow: "hidden" },
  groceries: { backgroundColor: colors.sage },
  panelRow: { alignItems: "flex-end", flexDirection: "row", gap: 12, paddingHorizontal: 18, paddingTop: 18 },
  panelCopy: { alignSelf: "center", flex: 1, gap: 4, paddingBottom: 14 },
  errorCard: { alignItems: "center", backgroundColor: "#fff3f1", borderColor: "#f1c7bd", borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 10, justifyContent: "space-between", padding: 14 },
  error: { color: "#9b4f40", flex: 1, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
