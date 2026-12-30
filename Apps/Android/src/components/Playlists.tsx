// Step 2: how long there is to fill, then the user's playlists. They only load
// when asked for: with the box empty that's all of them, otherwise the matches.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Keyboard, Pressable, Text, View, useWindowDimensions } from "react-native";
import { Cover } from "@/components/Cover";
import { SheetScreen } from "@/components/Layout";
import { Button, Field, Note, Title, WhereAndWhen, useStyles } from "@/components/ui";
import { errorText, spotify, type ApiResult, type PlaylistSummary, type TripView } from "@/lib/api";
import { minutes } from "@/lib/minutes";
import { useSettings } from "@/lib/settings";
import { whereAndWhen } from "@/lib/tripWords";
import { useRoom } from "@/lib/useRoom";
import { Icon } from "@/pictures/Icon";
import { Band } from "@/pictures/Picture";
import { useTheme } from "@/theme/theme";

type Props = {
  trip: TripView | null;
  onPicked: () => void;
  /** Messages, above the playlists. */
  messages?: ReactNode;
  /** The trip's other buttons, under them. */
  children?: ReactNode;
};

export function Playlists({ trip, onPicked, messages, children }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { baseUrl } = useSettings();
  const room = useRoom(baseUrl);
  const [filter, setFilter] = useState("");
  const [lists, setLists] = useState<ApiResult<PlaylistSummary[]> | null>(null);
  const [busy, setBusy] = useState(false);
  const playlists = lists?.ok && Array.isArray(lists.body) ? lists.body : [];

  async function load() {
    Keyboard.dismiss();
    setBusy(true);
    setLists(await spotify.playlists(baseUrl, filter.trim()));
    setBusy(false);
  }

  const line = whereAndWhen(trip);
  return (
    <SheetScreen
      title={room.value === null ? "What do you want to hear?" : `${minutes(room.value)} to fill`}
      lines={room.value === null ? 2 : 1}
      line={line && <WhereAndWhen parts={line} />}
      band={<Band width={width} />}
      settings
    >
      {messages}
      <Title>Pick a playlist</Title>
      <Field label="Name contains (optional)" value={filter} onChangeText={setFilter} returnKeyType="search" onSubmitEditing={load} />
      <Button title="Load playlists" onPress={load} busy={busy} kind={playlists.length > 0 ? "quiet" : "main"} height={playlists.length > 0 ? 52 : 64} />
      {lists && !lists.ok && <Note>Couldn&apos;t load your playlists: {errorText(lists)}</Note>}
      {lists?.ok && !playlists.length && (
        <Note>No playlists match. Only ones you made or share with others can be used.</Note>
      )}
      {playlists.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => {
            onPicked();
            router.push({ pathname: "/drive-music", params: { id: p.id, name: p.name } });
          }}
          style={({ pressed }) => [styles.listRow, { minHeight: 64, opacity: pressed ? 0.6 : 1 }]}
        >
          <Cover uri={p.image} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.songName, { fontSize: 18 }]} numberOfLines={1}>
              {p.name}
            </Text>
            <Text style={[styles.songLine, { fontSize: 15 }]}>{p.tracks} songs</Text>
          </View>
          <Icon name="forward" size={24} color={colors.text} />
        </Pressable>
      ))}
      {playlists.length > 0 && <Note>Playlists and covers are provided by Spotify.</Note>}
      {children}
    </SheetScreen>
  );
}
