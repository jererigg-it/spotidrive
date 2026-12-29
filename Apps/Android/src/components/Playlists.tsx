// Step 2: how long there is to fill, then the user's playlists. They only load
// when asked for: with the box empty that's all of them, otherwise the matches.
import { router } from "expo-router";
import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { Cover } from "@/components/Cover";
import { Button, Field, Note, Section, colors, styles } from "@/components/ui";
import { errorText, spotify, type ApiResult, type PlaylistSummary } from "@/lib/api";
import { minutes } from "@/lib/minutes";
import { useSettings } from "@/lib/settings";
import { useRoom } from "@/lib/useRoom";

export function Playlists({ onPicked }: { onPicked: () => void }) {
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

  return (
    <>
      <Text style={styles.heading}>
        {room.value === null ? "What do you want to hear?" : `${minutes(room.value)} to fill`}
      </Text>
      <Section title="Pick a playlist">
        <Field
          label="Name contains (optional)"
          value={filter}
          onChangeText={setFilter}
          returnKeyType="search"
          onSubmitEditing={load}
        />
        <Button title="Load playlists" onPress={load} busy={busy} secondary={playlists.length > 0} />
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
            style={({ pressed }) => [styles.listRow, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Cover uri={p.image} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "500" }} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={styles.note}>{p.tracks} songs</Text>
            </View>
            <Text style={styles.note}>›</Text>
          </Pressable>
        ))}
        {playlists.length > 0 && <Note>Playlists and cover art are provided by Spotify.</Note>}
      </Section>
    </>
  );
}
