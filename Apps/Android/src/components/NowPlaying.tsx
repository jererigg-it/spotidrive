// The song on now, at the top of the bottom panel. The cover opens it in Spotify;
// the rest opens the sheet with everything else about the trip.
import { Linking, Pressable, Text, View } from "react-native";
import { Cover } from "@/components/Cover";
import { Note } from "@/components/ui";
import { errorText, spotifyWebUrl } from "@/lib/api";
import type { Playing } from "@/lib/usePlaying";
import { Icon } from "@/pictures/Icon";
import { useTheme } from "@/theme/theme";

export function NowPlaying({ playing, onMore }: { playing: Playing; onMore: () => void }) {
  const { colors } = useTheme();
  const { item, isPlaying } = playing;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      {item && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open ${item.name} in Spotify`}
          onPress={() => Linking.openURL(spotifyWebUrl(item.uri))}
        >
          <Cover uri={(item.album?.images[1] ?? item.album?.images[0])?.url ?? null} size={72} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Shows more about your trip"
        onPress={onMore}
        style={({ pressed }) => ({ flex: 1, minHeight: 72, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flex: 1 }}>
          {item ? (
            <>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={{ color: colors.panelText, fontSize: 32, fontWeight: "700", includeFontPadding: false }}
              >
                {item.name}
              </Text>
              <Text numberOfLines={1} style={{ color: colors.panelSoft, fontSize: 22 }}>
                {isPlaying ? (item.artists?.map((a) => a.name).join(", ") ?? "Podcast episode") : "Paused in Spotify"}
              </Text>
            </>
          ) : (
            <Note on="panel">{withoutSong(playing)}</Note>
          )}
        </View>
        <Icon name="forward" size={24} color={colors.panelSoft} />
      </Pressable>
    </View>
  );
}

function withoutSong({ result }: Playing): string {
  if (!result) return "Checking Spotify…";
  if (result.status === 204) return "Nothing is playing. Open Spotify and press play.";
  // No answer at all: the trip's own message says why.
  if (result.status === 0) return "Can't check what's playing.";
  if (!result.ok) return `Can't check Spotify: ${errorText(result)}`;
  return "Spotify is playing something we can't show (probably an ad).";
}
