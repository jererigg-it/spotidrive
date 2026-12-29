// "When you arrive…": slides up just before the music starts, and again from the
// trip itself to change it. The server remembers the choice for next time.
import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Note, StepLabel, colors, styles } from "@/components/ui";
import type { DriveEnding } from "@/lib/api";

const CHOICES: { id: DriveEnding; title: string; detail: string }[] = [
  {
    id: "arrive",
    title: "Finish the song, then stop",
    detail: "Whatever is playing when you arrive plays to its end. Then the music stops.",
  },
  {
    id: "continue",
    title: "Keep the music going",
    detail: "Spotify carries on with its own songs after yours.",
  },
];

export function arrivalTitle(ending: DriveEnding | undefined) {
  return CHOICES.find((c) => c.id === ending)?.title ?? "Not chosen yet";
}

type Props = {
  visible: boolean;
  value: DriveEnding | null;
  onPick: (ending: DriveEnding) => void;
  onClose: () => void;
  disabled?: boolean;
  step?: string;
  problem?: string | null;
  /** Buttons under the choices. */
  children?: ReactNode;
};

export function ArrivalChoice({ visible, value, onPick, onClose, disabled, step, problem, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={sheet.behind} onPress={onClose} accessibilityLabel="Close" />
      <View style={[sheet.sheet, { paddingBottom: 20 + insets.bottom }]}>
        {step && <StepLabel>{step}</StepLabel>}
        <Text style={styles.heading}>When you arrive…</Text>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {CHOICES.map((c) => {
            const chosen = value === c.id;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen, disabled }}
                disabled={disabled}
                onPress={() => onPick(c.id)}
                style={[sheet.choice, chosen && sheet.chosen, disabled && { opacity: 0.6 }]}
              >
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "600" }}>{c.title}</Text>
                <Text style={styles.note}>{c.detail}</Text>
              </Pressable>
            );
          })}
        </View>
        <Note>We&apos;ll remember this for next time.</Note>
        {problem && <Text style={{ color: colors.bad }}>{problem}</Text>}
        {children}
      </View>
    </Modal>
  );
}

const sheet = StyleSheet.create({
  behind: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 14,
  },
  choice: { padding: 14, gap: 4, borderRadius: 12, borderWidth: 2, borderColor: colors.border },
  chosen: { borderColor: colors.accent },
});
