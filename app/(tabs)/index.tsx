import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useFocusEffect } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "@/components/AppButton";
import LoadingScreen from "@/components/LoadingScreen";
import ModeToggle from "@/components/ModeToggle";
import ReviewSheet, { Review } from "@/components/ReviewSheet";
import SignInScreen from "@/components/SignInScreen";
import { useAuth } from "@/components/context/authContext";
import { useModeContext } from "@/components/context/modeContext";
import { useTheme } from "@/hooks/useTheme";
import { processImage, ScanError } from "@/utils/api";
import {
  saveEvents,
  saveNote,
  toScheduleEvents,
  toTextNote,
} from "@/utils/writers";

// The live preview keeps the main queue permanently busy, which blocks Detox
// synchronization, so E2E runs render a placeholder and skip sign-in.
const IS_E2E = process.env.EXPO_PUBLIC_E2E === "true";

type Stage = "idle" | "processing" | "review" | "saving";
type Message = { kind: "success" | "error"; text: string };

export default function ScanScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const { state } = useModeContext();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);

  const [isCameraReady, setIsCameraReady] = useState(false);
  const [focused, setFocused] = useState(true);
  const [stage, setStage] = useState<Stage>("idle");
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  // Stop the camera while another tab is showing.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setIsCameraReady(false);
      };
    }, [])
  );

  useEffect(() => {
    if (message?.kind !== "success") return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  if (auth.loading) {
    return <View style={[styles.fill, { backgroundColor: theme.background }]} />;
  }
  if (!auth.method && !IS_E2E) {
    return <SignInScreen />;
  }
  if (!IS_E2E && !permission) {
    // Camera permissions are still loading.
    return <View style={[styles.fill, { backgroundColor: theme.background }]} />;
  }
  if (!IS_E2E && !permission?.granted) {
    return (
      <View
        style={[
          styles.fill,
          styles.centered,
          { backgroundColor: theme.background },
        ]}
      >
        <Ionicons name="camera-outline" size={56} color={theme.tint} />
        <Text style={[styles.permTitle, { color: theme.text }]}>
          Camera access needed
        </Text>
        <Text style={[styles.permBody, { color: theme.icon }]}>
          WriteMyCalendar uses the camera to read your handwritten schedule.
        </Text>
        <AppButton
          title={permission?.canAskAgain === false ? "Open Settings" : "Allow camera"}
          onPress={() =>
            permission?.canAskAgain === false
              ? Linking.openSettings()
              : requestPermission()
          }
          style={{ alignSelf: "stretch", marginTop: 24 }}
        />
      </View>
    );
  }

  const busy = stage !== "idle";

  async function handleCapture() {
    if (busy || !isCameraReady || !auth.method) return;
    const mode = state.mode;
    setMessage(null);
    setStage("processing");
    try {
      const photo = await camera.current?.takePictureAsync({
        base64: true,
        quality: 0.7,
      });
      if (!photo?.base64) {
        throw new ScanError("Couldn't take the photo. Please try again.");
      }
      const parsed = await processImage(photo.base64, mode, auth.method);

      if (mode === "calendar") {
        const events = toScheduleEvents(parsed);
        if (!events.length) {
          throw new ScanError(
            "No events found. Make sure the date and times are visible and try again."
          );
        }
        setReview({ mode, events });
      } else {
        const note = toTextNote(parsed);
        if (!note) {
          throw new ScanError("Couldn't find any text on that page.");
        }
        setReview({ mode, note });
      }
      setStage("review");
    } catch (error) {
      console.error("Error processing photo:", error);
      setMessage({
        kind: "error",
        text:
          error instanceof ScanError
            ? error.message
            : "Something went wrong. Please try again.",
      });
      setStage("idle");
    }
  }

  async function handleConfirm() {
    if (!review || !auth.method) return;
    setStage("saving");
    try {
      const text =
        review.mode === "calendar"
          ? await saveEvents(auth.method, review.events)
          : await saveNote(auth.method, review.note);
      setMessage({ kind: "success", text });
      setReview(null);
      setStage("idle");
    } catch (error) {
      console.error("Error saving:", error);
      setMessage({
        kind: "error",
        text:
          error instanceof Error ? error.message : "Couldn't save. Try again.",
      });
      // Keep the sheet open so nothing is lost and the user can retry.
      setStage("review");
    }
  }

  function handleRetake() {
    setReview(null);
    setMessage(null);
    setStage("idle");
  }

  const confirmLabel = !review
    ? ""
    : review.mode === "calendar"
    ? `Add ${review.events.length} event${review.events.length === 1 ? "" : "s"}`
    : auth.method === "google"
    ? "Save to Google Drive"
    : "Share note";

  return (
    <View style={[styles.fill, { backgroundColor: "#000" }]}>
      {IS_E2E ? (
        <View style={styles.fill} testID="camera_placeholder" />
      ) : (
        focused && (
          <CameraView
            style={StyleSheet.absoluteFill}
            onCameraReady={() => setIsCameraReady(true)}
            ref={camera}
            facing="back"
          />
        )
      )}

      {/* Framing guide */}
      <View pointerEvents="none" style={styles.guideWrap}>
        <View style={styles.guide} />
      </View>

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <ModeToggle disabled={busy} />
      </View>

      {message && (
        <Pressable
          onPress={() => setMessage(null)}
          accessibilityRole="alert"
          style={[
            styles.banner,
            {
              top: insets.top + 72,
              backgroundColor:
                message.kind === "success" ? "#1F8A4C" : theme.danger,
            },
          ]}
        >
          <Ionicons
            name={message.kind === "success" ? "checkmark-circle" : "alert-circle"}
            size={20}
            color="#fff"
          />
          <Text style={styles.bannerText}>{message.text}</Text>
        </Pressable>
      )}

      <View style={styles.bottom} pointerEvents="box-none">
        <Text style={styles.hint}>
          {state.mode === "calendar"
            ? "Fit your schedule card in the frame"
            : "Fit the page in the frame"}
        </Text>
        <Pressable
          testID="take_photo_button"
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          disabled={busy}
          onPress={handleCapture}
          style={({ pressed }) => [
            styles.shutterOuter,
            { opacity: busy ? 0.4 : 1 },
          ]}
        >
          {({ pressed }) => (
            <View
              style={[styles.shutterInner, pressed && { transform: [{ scale: 0.88 }] }]}
            />
          )}
        </Pressable>
      </View>

      {stage === "processing" && <LoadingScreen />}
      {review && (stage === "review" || stage === "saving") && (
        <ReviewSheet
          review={review}
          saving={stage === "saving"}
          confirmLabel={confirmLabel}
          onChange={setReview}
          onConfirm={handleConfirm}
          onRetake={handleRetake}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { alignItems: "center", justifyContent: "center", padding: 32 },
  permTitle: { fontSize: 22, fontWeight: "700", marginTop: 16 },
  permBody: { fontSize: 16, textAlign: "center", marginTop: 8, lineHeight: 22 },
  guideWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  guide: {
    width: "88%",
    height: "52%",
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.7)",
  },
  top: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center" },
  banner: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 14,
  },
  bannerText: { color: "#fff", fontSize: 15, fontWeight: "600", flex: 1 },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 28,
    alignItems: "center",
    gap: 16,
  },
  hint: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "500",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
  shutterOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#fff",
  },
});
