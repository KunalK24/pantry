import { ActionSheetIOS, Alert, Platform } from "react-native";

export type MenuOption = { label: string; onPress: () => void; destructive?: boolean };

/** Shows a native action sheet on iOS, or an alert with the same choices elsewhere. */
export function showActionMenu(title: string | undefined, options: MenuOption[]) {
  if (Platform.OS === "ios") {
    const destructiveIndex = options.findIndex((option) => option.destructive);
    ActionSheetIOS.showActionSheetWithOptions({
      title,
      options: [...options.map((option) => option.label), "Cancel"],
      cancelButtonIndex: options.length,
      destructiveButtonIndex: destructiveIndex < 0 ? undefined : destructiveIndex,
    }, (index) => { options[index]?.onPress(); });
    return;
  }
  Alert.alert(title ?? "", undefined, [
    ...options.map((option) => ({ text: option.label, style: option.destructive ? "destructive" as const : "default" as const, onPress: option.onPress })),
    { text: "Cancel", style: "cancel" as const },
  ]);
}
