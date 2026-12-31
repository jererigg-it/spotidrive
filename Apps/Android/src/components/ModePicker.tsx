// How the trip is made, with what each choice means for the user.
import { Pressable, Text, View } from "react-native";
import { Note } from "@/components/ui";
import type { TravelMode } from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { Icon } from "@/pictures/Icon";
import { useTheme } from "@/theme/theme";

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
  const { colors, radius, fonts } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {MODES.map(({ mode, label }) => {
        const chosen = mode === value;
        const color = chosen ? colors.modeChosenText : colors.modeText;
        return (
          <Pressable
            key={mode}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: chosen, disabled }}
            onPress={() => onPick(mode)}
            disabled={disabled}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 76,
              gap: 4,
              paddingVertical: 6,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.mode,
              backgroundColor: chosen ? colors.modeChosen : colors.mode,
              opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
            })}
          >
            <Icon name={mode} size={28} color={color} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color, fontSize: 14, fontFamily: fonts.semi }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What people have to know before they set off. Pass null to cover every way of travelling. */
export function ModeNotes({ mode, on }: { mode: TravelMode | null; on: "sheet" | "panel" }) {
  return (
    <>
      {(mode === null || mode === "drive") && (
        // Google Maps doesn't share the trip while Android Auto is connected (seen on 19 Dec).
        <Note on={on}>
          {mode === null && "Drive: "}
          {mode === null ? "disconnect" : "Disconnect"} Android Auto before you start. With it on, {APP_NAME}{" "}
          can&apos;t see your trip or fit the music to it.
        </Note>
      )}
      {mode !== "drive" && (
        <Note on={on}>
          {mode === null && "Walk, Cycle and Transit: "}
          {mode === null ? "until" : "Until"} you arrive or end the trip, {APP_NAME} sends your location to its
          server and to Google to work out the time left. Your location isn&apos;t saved on the server.
        </Note>
      )}
      {/* Google requires this warning for its walking and cycling routes. */}
      {(mode === null || mode === "walk" || mode === "bicycle") && (
        <Note on={on}>
          Take care: walking and cycling directions are in beta, and might sometimes be missing clear pavements,
          pedestrian paths or cycle paths.
        </Note>
      )}
      {(mode === null || mode === "transit") && <Note on={on}>Taking a taxi? Choose Drive and follow along in Maps.</Note>}
    </>
  );
}
