import { Link, Redirect, Tabs, usePathname } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text } from "react-native";

import { useAuth } from "@/auth/session";

export default function TabLayout() {
  const { session } = useAuth();
  const pathname = usePathname();
  if (!session) return <Redirect href="/" />;

  return (
    <Tabs screenOptions={{
      headerShown: true,
      headerStyle: { backgroundColor: "#f7f6f1" },
      headerTitleStyle: { color: "#244c38", fontSize: 22, fontWeight: "700" },
      headerShadowVisible: false,
      headerRight: () => (
        <Link href="/settings" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Open settings" style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
            <Text style={{ color: "#35644f", fontSize: 16, fontWeight: "600" }}>Settings</Text>
          </Pressable>
        </Link>
      ),
      tabBarActiveTintColor: "#35644f",
      tabBarInactiveTintColor: "#526354",
      tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      tabBarStyle: { backgroundColor: "#f7f6f1", borderTopColor: "#d8e4d9" },
    }}>
      <Tabs.Screen name="recipes" options={{ title: "Recipes", headerShown: pathname === "/recipes", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "book.closed", android: "menu_book", web: "menu_book" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="meal-planner" options={{ title: "Meal plan", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "calendar", android: "calendar_month", web: "calendar_month" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="pantry" options={{ title: "Pantry", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "tray.full", android: "kitchen", web: "kitchen" }} tintColor={color} size={24} /> }} />
      <Tabs.Screen name="grocery-list" options={{ title: "Groceries", tabBarIcon: ({ color }) => <SymbolView name={{ ios: "cart", android: "shopping_cart", web: "shopping_cart" }} tintColor={color} size={24} /> }} />
    </Tabs>
  );
}
