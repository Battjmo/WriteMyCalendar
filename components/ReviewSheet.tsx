import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import AppButton from "@/components/AppButton";
import { useTheme } from "@/hooks/useTheme";
import type { ScheduleEvent, TextNote } from "@/utils/writers";

export type Review =
  | { mode: "calendar"; events: ScheduleEvent[] }
  | { mode: "text"; note: TextNote };

interface Props {
  review: Review;
  saving: boolean;
  confirmLabel: string;
  onChange: (review: Review) => void;
  onConfirm: () => void;
  onRetake: () => void;
}

const timeFormat: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "2-digit",
};

/** Bottom sheet where the user checks (and fixes) what was read before saving. */
export default function ReviewSheet({
  review,
  saving,
  confirmLabel,
  onChange,
  onConfirm,
  onRetake,
}: Props) {
  const theme = useTheme();
  const isCalendar = review.mode === "calendar";
  const empty = isCalendar
    ? review.events.length === 0
    : !review.note.body.trim() && !review.note.title.trim();

  const firstEvent = isCalendar ? review.events[0] : undefined;

  return (
    <KeyboardAvoidingView
      style={StyleSheet.absoluteFill}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.backdrop} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: theme.background, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.heading, { color: theme.text }]}>
          {isCalendar ? "Check your schedule" : "Check your note"}
        </Text>
        {firstEvent && (
          <Text style={[styles.subheading, { color: theme.icon }]}>
            {firstEvent.start.toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </Text>
        )}

        {review.mode === "calendar" ? (
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {review.events.map((event, i) => (
              <View
                key={`${event.startISO}-${i}`}
                style={[
                  styles.row,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View style={styles.rowText}>
                  <Text style={[styles.time, { color: theme.tint }]}>
                    {event.start.toLocaleTimeString([], timeFormat)} –{" "}
                    {event.end.toLocaleTimeString([], timeFormat)}
                  </Text>
                  <Text style={[styles.title, { color: theme.text }]}>
                    {event.title}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${event.title}`}
                  hitSlop={10}
                  onPress={() =>
                    onChange({
                      mode: "calendar",
                      events: review.events.filter((_, j) => j !== i),
                    })
                  }
                >
                  <Ionicons name="close-circle" size={24} color={theme.icon} />
                </Pressable>
              </View>
            ))}
            {review.events.length === 0 && (
              <Text style={[styles.emptyText, { color: theme.icon }]}>
                Nothing left to add. Retake the photo to try again.
              </Text>
            )}
          </ScrollView>
        ) : (
          <ScrollView
            style={styles.list}
            keyboardShouldPersistTaps="handled"
          >
            <TextInput
              value={review.note.title}
              onChangeText={(title) =>
                onChange({ mode: "text", note: { ...review.note, title } })
              }
              placeholder="Title"
              placeholderTextColor={theme.icon}
              style={[
                styles.input,
                styles.titleInput,
                {
                  color: theme.text,
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
            />
            <TextInput
              value={review.note.body}
              onChangeText={(body) =>
                onChange({ mode: "text", note: { ...review.note, body } })
              }
              placeholder="Body"
              placeholderTextColor={theme.icon}
              multiline
              textAlignVertical="top"
              style={[
                styles.input,
                styles.bodyInput,
                {
                  color: theme.text,
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
            />
          </ScrollView>
        )}

        <View style={styles.actions}>
          <AppButton
            testID="confirm_button"
            title={confirmLabel}
            onPress={onConfirm}
            loading={saving}
            disabled={empty}
          />
          <AppButton
            testID="retake_button"
            title="Retake"
            variant="secondary"
            onPress={onRetake}
            disabled={saving}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    paddingBottom: 28,
    maxHeight: "75%",
  },
  heading: { fontSize: 22, fontWeight: "700" },
  subheading: { fontSize: 15, marginTop: 2 },
  list: { marginTop: 14, flexGrow: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  rowText: { flex: 1 },
  time: { fontSize: 14, fontWeight: "600" },
  title: { fontSize: 17, marginTop: 2 },
  emptyText: { fontSize: 15, textAlign: "center", paddingVertical: 24 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
  },
  titleInput: { marginBottom: 8, fontWeight: "600" },
  bodyInput: { minHeight: 140 },
  actions: { gap: 10, marginTop: 16 },
});
