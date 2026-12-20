import { Redirect, Tabs } from "expo-router";
import { SymbolView } from "expo-symbols";

import { useAuth } from "@/auth/session";
import { sansFont, serifFont } from "@/theme/typography";

export default function TabLayout() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/" />;

  return (
    <Tabs screenOptions={{
      headerShown: true,
      headerStyle: { backgroundColor: "#f7f6f1" },
      headerTitleStyle: { color: "#244c38", fontFamily: serifFont, fontSize: 26, fontWeight: "700" },
      headerShadowVisible: false,
      tabBarActiveTintColor: "#35644f",
      tabBarInactiveTintColor: "#526354",
      tabBarLabelStyle: { fontFamily: sansFont, fontSize: 12, fontWeight: "600" },
      tabBarStyle: { backgroundColor: "#f7f6f1", borderTopColor: "#d8e4d9" },
    }}>
      <Tabs.Screen name="home" options={{ title: "Home", headerShown: false, tabBarLabel: "Home", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "house", android: "home", web: "home" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="recipes" options={{ title: "Recipe book", tabBarLabel: "Recipes", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "book.closed", android: "menu_book", web: "menu_book" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="pantry" options={{ title: "Pantry", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "tray.full", android: "kitchen", web: "kitchen" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="meal-planner" options={{ title: "Meal Plan", tabBarLabel: "Meal Plan", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "calendar", android: "calendar_month", web: "calendar_month" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="grocery-list" options={{ title: "Grocery List", tabBarLabel: "Grocery List", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "cart", android: "shopping_cart", web: "shopping_cart" }} tintColor={color} size={24} /> }} />
    </Tabs>
  );
}
