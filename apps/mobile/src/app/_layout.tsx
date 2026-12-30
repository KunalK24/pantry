import { Stack } from "expo-router";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { AuthProvider } from "@/auth/session";
import { ActionMenuHost } from "@/components/actionMenu";
import ReminderSync from "@/components/reminders/ReminderSync";
import { colors } from "@/theme/colors";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
    <AuthProvider>
      <ReminderSync />
      <Stack screenOptions={{ headerShown: false, statusBarStyle: "dark", contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="account" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="guide" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="add-photo" options={{ gestureEnabled: false }} />
        <Stack.Screen name="edit-profile" options={{ presentation: "modal" }} />
        <Stack.Screen name="change-password" options={{ presentation: "modal" }} />
        <Stack.Screen name="delete-account" options={{ presentation: "modal" }} />
        <Stack.Screen name="staples" options={{ presentation: "modal" }} />
        <Stack.Screen name="friends/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="friends/report" options={{ presentation: "modal" }} />
        <Stack.Screen name="recipes/new" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="recipes/import" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
      </Stack>
      <ActionMenuHost />
    </AuthProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
