import React, { useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { GoogleSigninButton } from "@react-native-google-signin/google-signin";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/components/context/authContext";
import { useTheme } from "@/hooks/useTheme";
import { useColorScheme } from "@/hooks/useColorScheme";

const STEPS: { icon: "camera-outline" | "sparkles-outline" | "calendar-outline"; text: string }[] = [
  { icon: "camera-outline", text: "Photograph your handwritten schedule" },
  { icon: "sparkles-outline", text: "We read it and turn it into events" },
  { icon: "calendar-outline", text: "Check them, then add to your calendar" },
];

export default function SignInScreen() {
  const theme = useTheme();
  const scheme = useColorScheme() ?? "light";
  const insets = useSafeAreaInsets();
  const { signInWithGoogle, signInWithApple } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(signIn: () => Promise<boolean>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (e) {
      console.error("Sign-in failed:", e);
      setError("Sign-in didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + 48,
          paddingBottom: insets.bottom + 24,
        },
      ]}
    >
      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: theme.tint }]}>
          <Ionicons name="calendar" size={40} color={theme.onTint} />
        </View>
        <Text style={[styles.appName, { color: theme.text }]}>
          WriteMyCalendar
        </Text>
        <Text style={[styles.tagline, { color: theme.icon }]}>
          Turn your handwritten daily schedule into calendar events.
        </Text>

        <View style={styles.steps}>
          {STEPS.map((step) => (
            <View key={step.text} style={styles.step}>
              <Ionicons name={step.icon} size={22} color={theme.tint} />
              <Text style={[styles.stepText, { color: theme.text }]}>
                {step.text}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.buttons}>
        {error && (
          <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>
        )}
        <GoogleSigninButton
          size={GoogleSigninButton.Size.Wide}
          color={
            scheme === "dark"
              ? GoogleSigninButton.Color.Light
              : GoogleSigninButton.Color.Dark
          }
          style={styles.googleButton}
          disabled={busy}
          onPress={() => run(signInWithGoogle)}
        />
        {Platform.OS === "ios" && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={
              scheme === "dark"
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={6}
            style={styles.appleButton}
            onPress={() => run(signInWithApple)}
          />
        )}
        {busy && <ActivityIndicator color={theme.tint} />}
        <Text style={[styles.legal, { color: theme.icon }]}>
          Photos you take are sent to OpenAI to read your handwriting.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  hero: { alignItems: "center" },
  logo: {
    width: 80,
    height: 80,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  appName: { fontSize: 30, fontWeight: "800" },
  tagline: { fontSize: 17, textAlign: "center", marginTop: 8, lineHeight: 23 },
  steps: { marginTop: 36, gap: 16, alignSelf: "stretch" },
  step: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepText: { fontSize: 16, flex: 1 },
  buttons: { alignItems: "center", gap: 12 },
  googleButton: { width: 240, height: 48 },
  appleButton: { width: 240, height: 44 },
  error: { fontSize: 15, textAlign: "center" },
  legal: { fontSize: 13, textAlign: "center", marginTop: 8 },
});
