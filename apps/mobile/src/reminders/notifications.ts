import * as Notifications from "expo-notifications";
import { Alert, Linking } from "react-native";

// Without this, iOS stays silent while Pantry is open, which is when most cooking timers finish.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Whether this phone lets Pantry send notifications, without asking. */
export async function canNotify(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks for permission the first time. Later calls return the saved answer, since iOS only asks once. */
export async function requestNotifications(): Promise<boolean> {
  return await canNotify() || (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })).granted;
}

export function explainNotificationsOff() {
  Alert.alert("Notifications are off", "Allow notifications for Pantry in Settings to get reminders.", [
    { text: "Not now", style: "cancel" },
    { text: "Open Settings", onPress: () => void Linking.openSettings() },
  ]);
}
