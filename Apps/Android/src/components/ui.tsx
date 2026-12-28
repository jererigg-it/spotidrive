// Small shared building blocks for the backend test screens.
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
import type { ApiResult } from "@/lib/api";

export const colors = {
  bg: "#F4F5F7",
  card: "#FFFFFF",
  text: "#14161A",
  muted: "#6B7280",
  border: "#E2E4E9",
  accent: "#1DB954", // Spotify-ish green
  accentText: "#FFFFFF",
  ok: "#15803D",
  warn: "#B45309",
  bad: "#B91C1C",
};

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  busy,
  disabled,
  secondary,
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        off && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={secondary ? colors.text : colors.accentText} />
      ) : (
        <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} selectable>
        {value}
      </Text>
    </View>
  );
}

/** Status line + pretty-printed body of the last backend call. */
export function ResponseView({ result, label }: { result: ApiResult | null; label?: string }) {
  if (!result) return null;
  const tone =
    result.status === 0 ? colors.bad : result.ok ? colors.ok : result.status < 500 ? colors.warn : colors.bad;
  const head =
    result.status === 0 ? `No response · ${result.error}` : `HTTP ${result.status} · ${result.ms} ms`;
  const body =
    result.body == null
      ? "(empty body)"
      : typeof result.body === "string"
        ? result.body
        : JSON.stringify(result.body, null, 2);
  return (
    <View style={styles.response}>
      <Text style={[styles.responseHead, { color: tone }]}>
        {label ? `${label}: ` : ""}
        {head}
      </Text>
      <Text style={styles.mono} selectable>
        {body}
      </Text>
    </View>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <Text style={styles.note}>{children}</Text>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 16, gap: 16, paddingBottom: 40 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  cardTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    minHeight: 46,
    justifyContent: "center",
  },
  buttonSecondary: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: colors.accentText, fontWeight: "600", fontSize: 15 },
  buttonTextSecondary: { color: colors.text },
  buttonRow: { flexDirection: "row", gap: 8 },
  field: { gap: 4 },
  label: { fontSize: 13, color: colors.muted },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  rowLabel: { color: colors.muted, fontSize: 14 },
  rowValue: { color: colors.text, fontSize: 14, flexShrink: 1, textAlign: "right" },
  response: {
    backgroundColor: "#0F1115",
    borderRadius: 8,
    padding: 12,
    gap: 6,
  },
  responseHead: { fontWeight: "600", fontSize: 13 },
  mono: { fontFamily: "monospace", fontSize: 12, color: "#D1D5DB" },
  note: { fontSize: 13, color: colors.muted, lineHeight: 18 },
});
