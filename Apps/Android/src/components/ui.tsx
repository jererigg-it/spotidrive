// Small shared building blocks for the screens. The current theme decides how
// they look; Layout.tsx has the bigger pieces that hold them.
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { Icon } from "@/pictures/Icon";
import { themedStyles, useTheme } from "@/theme/theme";

/** A screen's big heading. It shrinks to fit rather than being cut off. */
export function Heading({ children, size = 44, lines = 1 }: { children: ReactNode; size?: number; lines?: number }) {
  const { colors, fonts, headingScale } = useTheme();
  const fontSize = Math.round(size * headingScale);
  return (
    <Text
      accessibilityRole="header"
      numberOfLines={lines}
      adjustsFontSizeToFit
      minimumFontScale={0.35}
      // Already big: letting it grow would only make it shrink to fit again.
      maxFontSizeMultiplier={1}
      style={{ color: colors.heading, fontFamily: fonts.heading, fontSize, letterSpacing: -0.03 * fontSize, includeFontPadding: false }}
    >
      {children}
    </Text>
  );
}

/** The line under a heading. */
export function UnderHeading({ children, size = 17, lines = 2 }: { children: ReactNode; size?: number; lines?: number }) {
  const { colors, fonts } = useTheme();
  return (
    <Text numberOfLines={lines} style={{ color: colors.headingSoft, fontFamily: fonts.semi, fontSize: size }}>
      {children}
    </Text>
  );
}

/** The same, for "Calgary Tower at 5:42": a long place is cut short, never the time. */
export function WhereAndWhen({ parts: [where, when], size = 17 }: { parts: [string, string]; size?: number }) {
  const { colors, fonts } = useTheme();
  const style = { color: colors.headingSoft, fontFamily: fonts.semi, fontSize: size };
  return (
    <View accessible accessibilityLabel={where + when} style={{ flexDirection: "row" }}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[style, { flexShrink: 1 }]}>
        {where}
      </Text>
      <Text maxFontSizeMultiplier={1.3} style={style}>{when}</Text>
    </View>
  );
}

/** A heading on a sheet. */
export function Title({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** main: the one to press. second: beside it, on a panel. quiet: on a sheet. */
  kind?: "main" | "second" | "quiet";
  height?: number;
  /** Shares a row equally with the buttons beside it. */
  grow?: boolean;
};

export function Button({ title, onPress, busy, disabled, kind = "main", height = 64, grow }: ButtonProps) {
  const { colors, fonts, radius } = useTheme();
  const off = disabled || busy;
  const [back, front] = {
    main: [colors.button, colors.buttonText],
    second: [colors.second, colors.secondText],
    quiet: [colors.field, colors.text],
  }[kind];
  const small = height < 60;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => ({
        ...(grow && { flex: 1 }),
        minHeight: height,
        paddingHorizontal: 12,
        paddingVertical: 8,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: kind === "quiet" ? radius.small : radius.button,
        backgroundColor: back,
        opacity: off ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={front} />
      ) : (
        <Text
          style={{
            color: front,
            fontFamily: kind === "quiet" ? fonts.semi : fonts.bold,
            fontSize: small ? 16 : 20,
            textAlign: "center",
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

/** A small square button beside a heading: Settings, or back. */
export function SquareButton({ icon, label, onPress }: { icon: "settings" | "back"; label: string; onPress: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.square,
        backgroundColor: colors.mode,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={icon === "back" ? 28 : 26} color={colors.modeText} />
    </Pressable>
  );
}

/** A box to type in, on a sheet. */
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.soft}
        cursorColor={colors.text}
        selectionColor={colors.off}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.note}>{label}</Text>
      <Text style={styles.rowValue} selectable>
        {value}
      </Text>
    </View>
  );
}

/** Small print. `on` says what it's written on, as each has its own colour. */
export function Note({ children, on = "sheet" }: { children: ReactNode; on?: "sheet" | "panel" }) {
  const styles = useStyles();
  return <Text style={[styles.note, on === "panel" && styles.panelNote]}>{children}</Text>;
}

/** Shared by the screens. Call it at the top of a component, like any hook. */
export const useStyles = themedStyles(({ colors, radius, fonts }) =>
  StyleSheet.create({
    title: { fontSize: 22, fontFamily: fonts.bold, color: colors.text },
    body: { fontSize: 16, fontFamily: fonts.semi, color: colors.text },
    label: { fontSize: 14, fontFamily: fonts.semi, color: colors.soft },
    note: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, color: colors.soft },
    panelNote: { color: colors.panelSoft },
    input: {
      minHeight: 52,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: radius.field,
      backgroundColor: colors.field,
      color: colors.text,
      fontFamily: fonts.semi,
      fontSize: 17,
    },
    row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
    rowValue: { flexShrink: 1, fontSize: 15, fontFamily: fonts.semi, color: colors.text, textAlign: "right" },
    buttons: { flexDirection: "row", gap: 12 },
    listRow: { flexDirection: "row", gap: 14, alignItems: "center" },
    // Names of songs, artists and playlists stay in the phone's own lettering.
    songName: { fontSize: 17, fontWeight: "600", color: colors.text },
    songLine: { fontSize: 14, color: colors.soft },
    link: { fontSize: 15, fontFamily: fonts.semi, color: colors.text, textDecorationLine: "underline" },
  }),
);
