import { Image, View } from "react-native";
import { useTheme } from "@/theme/theme";

/** Cover art from Spotify, or a plain square without one. Never cropped, and its corners stay nearly square, as Spotify asks. */
export function Cover({ uri, size = 60 }: { uri: string | null; size?: number }) {
  const { colors } = useTheme();
  const shape = { width: size, height: size, borderRadius: 4 };
  return uri ? (
    // "resize" loads the picture at the size it's shown, not its full size.
    <Image source={{ uri }} style={shape} resizeMode="contain" resizeMethod="resize" />
  ) : (
    <View style={[shape, { backgroundColor: colors.line }]} />
  );
}
