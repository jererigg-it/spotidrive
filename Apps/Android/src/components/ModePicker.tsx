// How the trip is made, with what each choice means for the user.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Note, colors } from "@/components/ui";
import type { TravelMode } from "@/lib/api";
import { APP_NAME } from "@/lib/appName";

const MODES: { mode: TravelMode; label: string }[] = [
  { mode: "drive", label: "Drive" },
  { mode: "walk", label: "Walk" },
  { mode: "bicycle", label: "Cycle" },
  { mode: "transit", label: "Transit" },
];

type Props = {
  /** Null when tapping one starts the trip straight away. */
  value: TravelMode | null;
  onPick: (mode: TravelMode) => void;
  disabled?: boolean;
};

export function ModePicker({ value, onPick, disabled }: Props) {
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.modes}>
        {MODES.map(({ mode, label }) => (
          <Pressable
            key={mode}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === value, disabled }}
            onPress={() => onPick(mode)}
            disabled={disabled}
            style={[styles.mode, mode === value && styles.picked, disabled && { opacity: 0.5 }]}
          >
            <Text style={[styles.label, mode === value && { color: colors.accentText }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {value === "drive" ? (
        <Note>Taking a taxi? Choose Drive and follow along in Maps.</Note>
      ) : (
        <Note>
          {value === null && "Walk, Cycle and Transit: "}
          {value === null ? "until" : "Until"} you arrive or end the trip, {APP_NAME} sends your location to its
          server and to Google to work out the time left. Your location isn&apos;t saved on the server.
        </Note>
      )}
      {/* Google requires this warning for its walking and cycling routes. */}
      {(value === null || value === "walk" || value === "bicycle") && (
        <Note>
          Take care: walking and cycling directions are in beta, and might sometimes be missing clear pavements,
          pedestrian paths or cycle paths.
        </Note>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  modes: { flexDirection: "row", gap: 8 },
  mode: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  picked: { backgroundColor: colors.accent, borderColor: colors.accent },
  label: { color: colors.text, fontSize: 14, fontWeight: "600" },
});
