// The three ways a screen is laid out. PictureScreen: a heading, a picture and a
// panel fixed to the bottom. SheetScreen: a heading and a sheet. SlideUp: a sheet
// that slides up over a screen. All of them scroll if the text doesn't fit.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Heading, SquareButton, Title, UnderHeading } from "@/components/ui";
import { themedStyles, useTheme } from "@/theme/theme";

const SIDE = 24;
/** The least room a picture gets before the screen starts to scroll. */
const LEAST_PICTURE = 220;

export type Space = { width: number; height: number; top: number; bottom: number };

type PictureScreenProps = {
  heading: ReactNode;
  panel: ReactNode;
  /** Drawn behind everything, once it's known how much room there is. */
  picture: (space: Space) => ReactNode;
  /** The picture in words, for screen readers. */
  describe?: string;
};

export function PictureScreen({ heading, panel, picture, describe }: PictureScreenProps) {
  const styles = useLayoutStyles();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [top, setTop] = useState(0);
  const [bottom, setBottom] = useState(0);
  const [height, setHeight] = useState(0);
  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, minHeight: window.height }}
        // Without this, the first tap after typing only closes the keyboard.
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
      >
        <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
          <View
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
            accessible={!!describe}
            accessibilityLabel={describe}
            accessibilityRole="image"
            importantForAccessibility={describe ? "yes" : "no-hide-descendants"}
          >
            {top > 0 && bottom > 0 && height > 0 && picture({ width: window.width, height, top, bottom })}
          </View>
          <View
            style={{ paddingTop: insets.top + 12, paddingHorizontal: SIDE }}
            onLayout={(e: LayoutChangeEvent) => setTop(e.nativeEvent.layout.height)}
          >
            {heading}
          </View>
          <View style={{ flex: 1, minHeight: LEAST_PICTURE }} />
          <View
            style={[styles.panel, { paddingBottom: Math.max(24, insets.bottom + 12) }]}
            onLayout={(e: LayoutChangeEvent) => setBottom(e.nativeEvent.layout.y)}
          >
            {panel}
          </View>
        </View>
      </ScrollView>
      <ClockCover />
    </View>
  );
}

type TopProps = { title: string; line?: ReactNode; back?: boolean; settings?: boolean; lines?: number };

/** The heading of a screen with a sheet, with its small buttons. */
export function ScreenTop({ title, line, back, settings, lines = 1 }: TopProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 12, paddingHorizontal: SIDE, paddingBottom: 20, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {back && <SquareButton icon="back" label="Back" onPress={goBack} />}
        <View style={{ flex: 1 }}>
          <Heading lines={lines}>{title}</Heading>
        </View>
        {settings && <SquareButton icon="settings" label="Settings" onPress={openSettings} />}
      </View>
      {typeof line === "string" ? <UnderHeading>{line}</UnderHeading> : line}
    </View>
  );
}

/** Keeps what's scrolled away from showing behind the phone's clock. */
export function ClockCover() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.background }} />;
}

export const openSettings = () => router.push("/settings");
/** A shared place or a Spotify login can open the app without a screen to go back to. */
const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

export function SheetScreen({ children, band, ...top }: TopProps & { children: ReactNode; band?: ReactNode }) {
  const styles = useLayoutStyles();
  const insets = useSafeAreaInsets();
  return (
    // Android draws the app behind the keyboard, so this makes room for it:
    // the box being typed in stays in view, and the rest can be scrolled to.
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" overScrollMode="never">
        <ScreenTop {...top} />
        {band}
        <View style={[styles.sheet, { flexGrow: 1, paddingBottom: Math.max(24, insets.bottom + 12) }]}>{children}</View>
      </ScrollView>
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

type SlideUpProps = { visible: boolean; title: string; onClose: () => void; children: ReactNode };

export function SlideUp({ visible, title, onClose, children }: SlideUpProps) {
  const styles = useLayoutStyles();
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
      <View style={styles.behind}>
        <Pressable style={{ flex: 1, minHeight: insets.top + 40 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <ScrollView style={styles.slideUp} contentContainerStyle={[styles.slideUpInside, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
          <Title>{title}</Title>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Splits a sheet into parts. */
export function Line() {
  const { colors } = useTheme();
  return <View style={{ height: 2, backgroundColor: colors.line }} />;
}

export const useLayoutStyles = themedStyles(({ colors, radius }) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    panel: {
      gap: 16,
      paddingTop: 20,
      paddingHorizontal: SIDE,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      backgroundColor: colors.panel,
    },
    sheet: {
      gap: 14,
      paddingTop: 20,
      paddingHorizontal: SIDE,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      backgroundColor: colors.sheet,
    },
    behind: { flex: 1, backgroundColor: colors.backdrop },
    slideUp: {
      flexGrow: 0,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      backgroundColor: colors.sheet,
    },
    slideUpInside: { gap: 14, paddingTop: 28, paddingHorizontal: SIDE },
  }),
);
