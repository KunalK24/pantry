import { Stack } from "expo-router";

export const unstable_settings = { anchor: "index" };

export default function RecipeStackLayout() {
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="[id]" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
    <Stack.Screen name="new" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
    <Stack.Screen name="import" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
  </Stack>;
}
