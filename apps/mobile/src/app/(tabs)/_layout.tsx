import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";

import { useAuth } from "@/auth/session";
import FloatingTabBar from "@/components/FloatingTabBar";
import { colors } from "@/theme/colors";

export default function TabLayout() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/" />;

  return (
    <Tabs tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="recipes" options={{ title: "Recipes" }} />
      <Tabs.Screen name="pantry" options={{ title: "Pantry" }} />
      <Tabs.Screen name="meal-planner" options={{ title: "Planner" }} />
      <Tabs.Screen name="grocery-list" options={{ title: "Groceries" }} />
    </Tabs>
  );
}
