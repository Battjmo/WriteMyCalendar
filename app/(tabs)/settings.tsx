import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "@/components/AppButton";
import { useAuth } from "@/components/context/authContext";
import { useTheme } from "@/hooks/useTheme";

const TIPS = [
  "Write the date in the top right corner.",
  "One event per line, like “9:00-10:00: Write report”.",
  "Cross out mistakes. Scribbled-out lines are skipped.",
  "Use good light and hold the camera flat above the card.",
];

export default function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { method, email, signOut } = useAuth();

  function confirmSignOut() {
    Alert.alert("Sign out?", "You'll need to sign in again to scan a card.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => signOut() },
    ]);
  }

  const card = {
    backgroundColor: theme.card,
    borderColor: theme.border,
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
    >
      <Text style={[styles.heading, { color: theme.text }]}>Settings</Text>

      <Text style={[styles.section, { color: theme.icon }]}>ACCOUNT</Text>
      <View style={[styles.card, card]}>
        {method ? (
          <>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              Signed in with {method === "google" ? "Google" : "Apple"}
            </Text>
            {email && (
              <Text style={[styles.cardBody, { color: theme.icon }]}>{email}</Text>
            )}
            <Text style={[styles.cardBody, { color: theme.icon }]}>
              {method === "google"
                ? "Events are added to your primary Google Calendar."
                : "Events are added to a calendar on this device."}
            </Text>
            <AppButton
              title="Sign out"
              variant="danger"
              onPress={confirmSignOut}
              style={{ marginTop: 14 }}
            />
          </>
        ) : (
          <Text style={[styles.cardBody, { color: theme.icon }]}>
            You’re not signed in. Go to the Scan tab to sign in.
          </Text>
        )}
      </View>

      <Text style={[styles.section, { color: theme.icon }]}>
        TIPS FOR BETTER SCANS
      </Text>
      <View style={[styles.card, card]}>
        {TIPS.map((tip) => (
          <Text key={tip} style={[styles.tip, { color: theme.text }]}>
            •  {tip}
          </Text>
        ))}
      </View>

      <Text style={[styles.section, { color: theme.icon }]}>PRIVACY</Text>
      <View style={[styles.card, card]}>
        <Text style={[styles.cardBody, { color: theme.icon }]}>
          Photos are sent to OpenAI to read your handwriting. They aren’t kept
          on your device after scanning.
        </Text>
      </View>

      <Text style={[styles.version, { color: theme.icon }]}>
        WriteMyCalendar {Constants.expoConfig?.version}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 40 },
  heading: { fontSize: 32, fontWeight: "800", marginBottom: 8 },
  section: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.5,
    marginTop: 24,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: { borderWidth: 1, borderRadius: 16, padding: 16 },
  cardTitle: { fontSize: 17, fontWeight: "600" },
  cardBody: { fontSize: 15, marginTop: 4, lineHeight: 21 },
  tip: { fontSize: 16, lineHeight: 24, marginVertical: 2 },
  version: { textAlign: "center", fontSize: 13, marginTop: 32 },
});
