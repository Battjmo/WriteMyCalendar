import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Mode, useModeContext } from "@/components/context/modeContext";

const OPTIONS: { value: Mode; label: string; icon: "calendar-outline" | "document-text-outline" }[] = [
  { value: "calendar", label: "Calendar", icon: "calendar-outline" },
  { value: "text", label: "Note", icon: "document-text-outline" },
];

/** Segmented control; designed to sit on top of the camera feed. */
export default function ModeToggle({ disabled = false }: { disabled?: boolean }) {
  const { state, dispatch } = useModeContext();

  return (
    <View style={[styles.track, disabled && { opacity: 0.5 }]}>
      {OPTIONS.map((option) => {
        const selected = state.mode === option.value;
        return (
          <Pressable
            key={option.value}
            testID={`mode_${option.value}`}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() =>
              dispatch({ type: "CHANGE_MODE", payload: option.value })
            }
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Ionicons
              name={option.icon}
              size={16}
              color={selected ? "#111" : "#fff"}
            />
            <Text style={[styles.label, { color: selected ? "#111" : "#fff" }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 999,
    padding: 4,
  },
  segment: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  segmentSelected: { backgroundColor: "#fff" },
  label: { fontSize: 15, fontWeight: "600" },
});
