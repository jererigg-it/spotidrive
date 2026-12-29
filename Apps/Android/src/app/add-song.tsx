// "Add a song", opened while the music is running: search Spotify and put a song
// in the queue. The server tells the DJ, which plans the rest of the trip around it.
import { useState } from "react";
import { Keyboard, Linking, Pressable, Text, View } from "react-native";
import { Cover } from "@/components/Cover";
import { SheetScreen } from "@/components/Layout";
import { Button, Field, Note, Title, useStyles } from "@/components/ui";
import { errorText, spotify, spotifyWebUrl, type ApiResult, type Track } from "@/lib/api";
import { songLength } from "@/lib/minutes";
import { useSettings } from "@/lib/settings";
import { useTheme } from "@/theme/theme";

export default function AddSongScreen() {
  const { baseUrl } = useSettings();
  const [track, setTrack] = useState("");
  const [artist, setArtist] = useState("");
  const [search, setSearch] = useState<ApiResult<Track[]> | null>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState<string | null>(null); // uri being added
  const [added, setAdded] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const hits = search?.ok && Array.isArray(search.body) ? search.body : [];
  const ready = !!track.trim() && !!artist.trim();

  async function find() {
    if (!ready || searching) return;
    Keyboard.dismiss();
    setSearching(true);
    setProblem(null);
    setSearch(await spotify.search(baseUrl, track.trim(), artist.trim()));
    setAdded([]);
    setSearching(false);
  }

  async function add(song: Track) {
    if (adding) return; // one at a time, so repeated taps don't queue it twice
    setAdding(song.uri);
    setProblem(null);
    const res = await spotify.queue(baseUrl, song);
    if (res.ok) setAdded((now) => [...now, song.uri]);
    else setProblem(`Couldn't add it: ${errorText(res)}`);
    setAdding(null);
  }

  return (
    <SheetScreen title="Add a song" back>
      <Field label="Song" value={track} onChangeText={setTrack} autoCapitalize="words" />
      <Field
        label="Artist"
        value={artist}
        onChangeText={setArtist}
        autoCapitalize="words"
        returnKeyType="search"
        onSubmitEditing={find}
      />
      <Button title="Search" onPress={find} busy={searching} disabled={!ready} />

      {problem && <Note>{problem}</Note>}
      {search && !search.ok && <Note>Couldn&apos;t search: {errorText(search)}</Note>}
      {search?.ok && hits.length === 0 && <Note>Nothing found. Check the spelling.</Note>}
      {hits.length > 0 && (
        <>
          <Title>Results</Title>
          {hits.map((song) => (
            <SongRow
              key={song.uri}
              song={song}
              onAdd={() => add(song)}
              state={added.includes(song.uri) ? "added" : adding === song.uri ? "adding" : null}
              locked={adding !== null}
            />
          ))}
          <Note>Song details and covers are provided by Spotify.</Note>
        </>
      )}
      <View style={{ flex: 1 }} />
      <Note>It plays after any song that&apos;s already queued. The rest of your trip is planned around it.</Note>
    </SheetScreen>
  );
}

type RowProps = {
  song: Track;
  onAdd: () => void;
  state: "adding" | "added" | null;
  /** Another song is being added: ignore taps until it's done. */
  locked: boolean;
};

/** Cover and name (tap to open in Spotify), and a button to add it. */
function SongRow({ song, onAdd, state, locked }: RowProps) {
  const styles = useStyles();
  const { colors, radius, fonts } = useTheme();
  const added = state === "added";
  return (
    <View style={styles.listRow}>
      <Pressable
        onPress={() => Linking.openURL(spotifyWebUrl(song.uri))}
        style={({ pressed }) => [styles.listRow, { flex: 1, opacity: pressed ? 0.6 : 1 }]}
        accessibilityHint="Opens in Spotify"
      >
        <Cover uri={song.img} />
        <View style={{ flex: 1 }}>
          <Text style={styles.songName} numberOfLines={1}>
            {song.name}
          </Text>
          <Text style={[styles.songLine, { fontSize: 15 }]} numberOfLines={1}>
            {song.artist}, {songLength(song.duration_ms)}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={added ? `Added ${song.name}` : `Add ${song.name}`}
        onPress={onAdd}
        disabled={locked || added}
        style={({ pressed }) => ({
          minWidth: 76,
          minHeight: 48,
          paddingHorizontal: 8,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius.small,
          backgroundColor: added ? undefined : colors.chosen,
          opacity: pressed || (locked && state === null) ? 0.5 : 1,
        })}
      >
        <Text style={{ color: added ? colors.added : colors.chosenText, fontFamily: fonts.bold, fontSize: 16 }}>
          {added ? "Added" : state === "adding" ? "Adding…" : "Add"}
        </Text>
      </Pressable>
    </View>
  );
}
