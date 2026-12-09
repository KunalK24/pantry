import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { AuthProvider } from "@/auth/session";

export default function RootLayout() {
  return (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="settings" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
      </Stack>
      <StatusBar style="auto" />
    </AuthProvider>
  );
}
