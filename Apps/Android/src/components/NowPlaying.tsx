// What Spotify is playing, while the trip is showing. Tap to open it in Spotify.
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Cover } from "@/components/Cover";
import { Note, colors, styles } from "@/components/ui";
import { errorText, spotify, spotifyWebUrl, type ApiResult, type NowPlaying as Playing } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { usePolling } from "@/lib/usePolling";

const REFRESH_MS = 30_000; // each check asks Spotify

export function NowPlaying() {
  const { baseUrl } = useSettings();
  const [result, setResult] = useState<ApiResult<Playing> | null>(null);
  usePolling(async () => setResult(await spotify.playing(baseUrl)), REFRESH_MS);

  if (!result) return <Note>Checking Spotify…</Note>;
  if (result.status === 204) return <Note>Nothing is playing. Open Spotify and press play.</Note>;
  if (!result.ok || !result.body || typeof result.body !== "object") {
    return <Note>Can&apos;t check Spotify: {errorText(result)}</Note>;
  }
  const { item, is_playing } = result.body;
  if (!item) return <Note>Spotify is playing something we can&apos;t show (probably an ad).</Note>;
  return (
    <Pressable
      onPress={() => Linking.openURL(spotifyWebUrl(item.uri))}
      style={({ pressed }) => [styles.listRow, { opacity: pressed ? 0.6 : 1 }]}
      accessibilityHint="Opens in Spotify"
    >
      <Cover uri={item.album?.images.at(-1)?.url ?? null} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: "600" }} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.note} numberOfLines={1}>
          {item.artists?.map((a) => a.name).join(", ") ?? "Podcast episode"}
          {is_playing ? "" : " · paused, press play in Spotify"}
        </Text>
      </View>
    </Pressable>
  );
}
