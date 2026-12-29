import type { FoodArtName } from "@pantry/shared/food-art";
import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { FoodRow, Plank } from "@/components/Shelf";
import { Banner, placeholderColor } from "@/components/ui/form";
import { colors, shelfTones } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

export function accountErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status !== 500) return error.message;
  return "Something went wrong. Please try again later.";
}

/** A screen for one account task: a back button, a serif title, then its fields and actions. */
export function AccountForm({ title, description, onBack, foods, children, footer }: {
  title: string;
  /** Stands the title on a shelf with these foods, used on the welcome screen. */
  foods?: readonly FoodArtName[];
  description?: string;
  /** Leave out on a first screen, such as sign-in, that has nowhere to go back to. */
  onBack?: () => void;
  children: ReactNode;
  /** Links shown under the form, such as "Already have an account?". */
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  if (foods) {
    return (
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Stack.Screen options={{ statusBarStyle: "light" }} />
        <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.wall, { paddingTop: insets.top + 36 }]}>
            <View style={styles.disc} />
            <Text accessibilityRole="header" style={[styles.wallTitle, title.length > 20 && styles.wallTitleLong]}>{title}</Text>
            {description ? <Text style={styles.wallDescription}>{description}</Text> : null}
            <FoodRow foods={foods} height={132} width={320} settle style={styles.wallFoods} />
          </View>
          <Plank thickness={14} />
          <View style={styles.wallForm}>
            <View style={styles.form}>{children}</View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[styles.content, !onBack && styles.centered]} keyboardShouldPersistTaps="handled">
          {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onBack} style={styles.back}>
            <SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} tintColor={colors.text} size={17} weight="semibold" />
          </Pressable> : null}
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {description ? <Text style={styles.description}>{description}</Text> : null}
          </View>
          <View style={styles.form}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Groups fields in a white card, matching the app's other forms. */
export function AccountFields({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function AccountField({ label, trailing, ...input }: TextInputProps & { label: string; trailing?: ReactNode }) {
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {trailing}
      </View>
      <TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} placeholderTextColor={placeholderColor}
        style={styles.input} {...input} />
    </View>
  );
}

export function AccountMessage({ kind, children }: { kind: "error" | "success"; children: ReactNode }) {
  return <Banner tone={kind === "error" ? "error" : "info"}>{children}</Banner>;
}

export function AccountButton({ label, busy, disabled = false, destructive = false, onPress }: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, destructive && styles.destructive, (busy || disabled) && styles.disabled, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

/** A plain text link, for "Forgot password?" and similar. */
export function AccountLink({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="link" hitSlop={8} onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
    <Text style={styles.link}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { flexGrow: 1, gap: 24, paddingHorizontal: 20, paddingBottom: 32, paddingTop: 8 },
  wall: { backgroundColor: colors.primary, overflow: "hidden", paddingHorizontal: 24 },
  disc: { backgroundColor: shelfTones.home.disc, borderRadius: 999, height: 380, position: "absolute", right: -110, top: "40%", width: 380 },
  wallTitle: { color: colors.onPrimary, fontFamily: serifFont, fontSize: 56, fontWeight: "700", letterSpacing: -2 },
  wallTitleLong: { fontSize: 36, letterSpacing: -1, lineHeight: 42, marginBottom: 6 },
  wallDescription: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 18, lineHeight: 26, maxWidth: 280 },
  wallFoods: { justifyContent: "center", marginTop: 28 },
  wallForm: { gap: 24, paddingHorizontal: 20, paddingTop: 24 },
  centered: { justifyContent: "center" },
  back: {
    alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.surface, borderRadius: 20, height: 40, justifyContent: "center", width: 40,
  },
  heading: { gap: 8, paddingHorizontal: 4 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 38, fontWeight: "700", letterSpacing: -1, lineHeight: 42 },
  description: { color: colors.textMuted, fontFamily: sansFont, fontSize: 16, lineHeight: 23 },
  form: { gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 20, gap: 14, padding: 14 },
  field: { gap: 6 },
  labelRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  label: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  input: {
    backgroundColor: colors.surfaceMuted, borderRadius: 10, color: colors.text, fontFamily: sansFont, fontSize: 17, minHeight: 48, paddingHorizontal: 12,
  },
  button: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 26, justifyContent: "center", minHeight: 52 },
  destructive: { backgroundColor: colors.danger },
  buttonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
  footer: { alignItems: "center", gap: 14 },
  link: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
});
