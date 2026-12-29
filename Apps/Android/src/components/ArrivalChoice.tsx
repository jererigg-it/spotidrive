// "When you arrive": slides up from the song screen, and during the trip to change
// it. The server remembers the choice for next time.
import { Pressable, Text, View } from "react-native";
import { SlideUp } from "@/components/Layout";
import { Button, Note, useStyles } from "@/components/ui";
import type { DriveEnding } from "@/lib/api";
import { useTheme } from "@/theme/theme";

const CHOICES: { id: DriveEnding; title: string; detail: string }[] = [
  {
    id: "arrive",
    title: "Finish the song, then stop",
    detail: "Whatever is playing when you arrive plays to its end.",
  },
  {
    id: "continue",
    title: "Keep the music going",
    detail: "Spotify carries on with its own songs after yours.",
  },
];

export function arrivalTitle(ending: DriveEnding | null | undefined) {
  return CHOICES.find((c) => c.id === ending)?.title ?? "Not chosen yet";
}

type ChoicesProps = {
  value: DriveEnding | null;
  onPick: (ending: DriveEnding) => void;
  disabled?: boolean;
};

export function ArrivalChoices({ value, onPick, disabled }: ChoicesProps) {
  const styles = useStyles();
  const { colors, radius, fonts } = useTheme();
  return (
    <>
      <View accessibilityRole="radiogroup" style={{ gap: 14 }}>
        {CHOICES.map((c) => {
          const chosen = value === c.id;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen, disabled }}
              disabled={disabled}
              onPress={() => onPick(c.id)}
              style={{
                padding: 16,
                gap: 4,
                borderRadius: radius.button,
                borderWidth: 3,
                borderColor: chosen ? colors.chosen : colors.line,
                opacity: disabled ? 0.6 : 1,
              }}
            >
              <Text style={{ color: colors.text, fontSize: 18, fontFamily: fonts.semi }}>{c.title}</Text>
              <Text style={styles.note}>{c.detail}</Text>
            </Pressable>
          );
        })}
      </View>
      <Note>We&apos;ll remember this for next time.</Note>
    </>
  );
}

export function ArrivalChoice({ visible, onClose, ...choices }: ChoicesProps & { visible: boolean; onClose: () => void }) {
  return (
    <SlideUp visible={visible} title="When you arrive" onClose={onClose}>
      <ArrivalChoices {...choices} />
      <Button title="Done" onPress={onClose} />
    </SlideUp>
  );
}
