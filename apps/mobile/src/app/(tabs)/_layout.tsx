import { Redirect, router, Stack, useSegments } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useEffect } from "react";

import { useAuth } from "@/auth/session";
import FloatingTabBar from "@/components/FloatingTabBar";
import { takePendingInvite } from "@/friends/pending-invite";
import { useProfileCheck } from "@/hooks/useProfileCheck";
import { colors, shelfTones } from "@/theme/colors";

/** Which shelf colour each tab's header has, so the status bar can stay readable over it. */
const tabTones = {
  home: shelfTones.home,
  recipes: shelfTones.recipes,
  pantry: shelfTones.pantry,
  "meal-planner": shelfTones.planner,
  "grocery-list": shelfTones.groceries,
};

export default function TabLayout() {
  const { session } = useAuth();
  const tab = useSegments().find((segment): segment is keyof typeof tabTones => segment in tabTones) ?? "home";
  useProfileCheck(session?.token ?? null);
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    // An invite opened before signing in continues here.
    const token = takePendingInvite();
    if (token) router.push({ pathname: "/friends/invite", params: { token } });
  }, [userId]);
  if (!session) return <Redirect href="/" />;

  return <>
    <Stack.Screen options={{ statusBarStyle: tabTones[tab].isDark ? "light" : "dark" }} />
    <Tabs tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="recipes" options={{ title: "Recipes" }} />
      <Tabs.Screen name="pantry" options={{ title: "Pantry" }} />
      <Tabs.Screen name="meal-planner" options={{ title: "Planner" }} />
      <Tabs.Screen name="grocery-list" options={{ title: "Groceries" }} />
    </Tabs>
  </>;
}
