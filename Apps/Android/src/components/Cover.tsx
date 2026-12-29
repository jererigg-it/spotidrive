import { Image, View } from "react-native";
import { colors } from "@/components/ui";

/** Cover art from Spotify, or a plain square without one. */
export function Cover({ uri }: { uri: string | null }) {
  return uri ? (
    // "resize" loads the picture at the size it's shown, not its full size.
    <Image source={{ uri }} style={size} resizeMethod="resize" />
  ) : (
    <View style={[size, { backgroundColor: colors.border }]} />
  );
}

const size = { width: 44, height: 44, borderRadius: 4 } as const;
