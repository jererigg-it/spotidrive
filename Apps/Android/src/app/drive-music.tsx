// Opened by tapping a playlist: choose how it's used. Shuffle it, play it in
// order from a song you tap, or pick songs. Favourites (stars) are kept for the end.
// This screen only previews what fits; the DJ on the server makes the real choices.
import { router, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrivalChoice, arrivalTitle } from "@/components/ArrivalChoice";
import { ClockCover, ScreenTop, useLayoutStyles } from "@/components/Layout";
import { Button, Note, useStyles } from "@/components/ui";
import { drive, errorText, spotify, type ApiResult, type DriveEnding, type DriveMode, type Track } from "@/lib/api";
import { minutes, songLength } from "@/lib/minutes";
import { planPreview } from "@/lib/planPreview";
import { useSettings } from "@/lib/settings";
import { useRoom, type Room } from "@/lib/useRoom";
import { Icon } from "@/pictures/Icon";
import { Band } from "@/pictures/Picture";
import { themedStyles, useTheme } from "@/theme/theme";

const MODES: { id: DriveMode; title: string; help: string }[] = [
  { id: "shuffle", title: "Shuffle", help: "Star the songs you want to arrive to." },
  {
    id: "order",
    title: "In order",
    help: "Tap the song to start from. Highlighted songs fit your trip. Star the ones to arrive to.",
  },
  {
    id: "pick",
    title: "Pick",
    help: "Tap songs in the order you want to hear them. Star the ones to arrive to.",
  },
];

export default function DriveMusicScreen() {
  const styles = useStyles();
  const layout = useLayoutStyles();
  const list = useListStyles();
  const { baseUrl } = useSettings();
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [tracks, setTracks] = useState<ApiResult<Track[]> | null>(null);
  const [mode, setMode] = useState<DriveMode>("shuffle");
  const [start, setStart] = useState<string | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<DriveEnding | null>(null); // last time's choice
  const [ending, setEnding] = useState<DriveEnding | null>(null); // picked now
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const roomMs = useRoom(baseUrl);

  useEffect(() => {
    let cancelled = false;
    void spotify.playlistTracks(baseUrl, id).then((res) => {
      if (!cancelled) setTracks(res);
    });
    return () => {
      cancelled = true;
    };
  }, [baseUrl, id]);

  useEffect(() => {
    void drive.musicStatus(baseUrl).then((res) => {
      if (res.ok && res.body && typeof res.body === "object") setSaved(res.body.ending);
    });
  }, [baseUrl]);

  // A playlist can hold the same song twice; one row is enough.
  const songs = useMemo(() => {
    const all = tracks?.ok && Array.isArray(tracks.body) ? tracks.body : [];
    return [...new Map(all.map((t) => [t.uri, t])).values()];
  }, [tracks]);

  const preview = useMemo(
    () =>
      planPreview(songs, {
        mode,
        start,
        picks,
        favourites,
        roomMs: roomMs.value,
        overlapMs: roomMs.overlapMs,
      }),
    [songs, mode, start, picks, favourites, roomMs.value, roomMs.overlapMs],
  );

  /** How the songs use the time, for the picture. */
  const filled = useMemo(() => {
    const { chosenMs, shuffleMs, favouriteMs, roles } = preview;
    const total = chosenMs + shuffleMs + favouriteMs;
    if (roomMs.value === null || total <= 0) return null;
    const byUri = new Map(songs.map((s) => [s.uri, s.duration_ms]));
    const lengths = favourites.filter((uri) => roles.get(uri) === "favourite").map((uri) => byUri.get(uri) ?? 0);
    const sum = lengths.reduce((a, b) => a + b, 0) || 1;
    return {
      chosen: chosenMs / total,
      shuffled: shuffleMs / total,
      favourites: lengths.map((ms) => (ms / sum) * (favouriteMs / total)),
    };
  }, [preview, songs, favourites, roomMs.value]);

  const tapSong = useCallback(
    (uri: string) => {
      if (mode === "order") setStart(uri);
      if (mode === "pick") setPicks((now) => toggled(now, uri));
    },
    [mode],
  );
  const tapStar = useCallback((uri: string) => setFavourites((now) => toggled(now, uri)), []);

  async function begin() {
    setStarting(true);
    setProblem(null);
    if (ending && ending !== saved) {
      const changed = await drive.setEnding(baseUrl, ending);
      if (!changed.ok) {
        setStarting(false);
        return setProblem(`Couldn't save your choice: ${errorText(changed)}`);
      }
      setSaved(ending);
    }
    const res = await drive.startMusic(baseUrl, {
      playlistId: id,
      name,
      mode,
      start: mode === "order" ? start : undefined,
      picks: mode === "pick" ? picks : undefined,
      favourites,
    });
    setStarting(false);
    if (!res.ok) return setProblem(`Couldn't start: ${errorText(res)}`);
    router.dismissTo("/");
  }

  const ready =
    songs.length > 0 &&
    (mode === "shuffle" ||
      (mode === "order" && start !== null) ||
      (mode === "pick" && picks.length + favourites.length > 0));

  // Kept the same between redraws, so only rows that changed are drawn again.
  const renderSong = useCallback(
    ({ item }: { item: Track }) => (
      <SongRow
        uri={item.uri}
        name={item.name}
        artist={item.artist}
        durationMs={item.duration_ms}
        role={preview.roles.get(item.uri) ?? null}
        number={mode === "pick" ? picks.indexOf(item.uri) + 1 : 0}
        isStart={mode === "order" && item.uri === start}
        starred={favourites.includes(item.uri)}
        tappable={mode !== "shuffle"}
        onTap={tapSong}
        onStar={tapStar}
      />
    ),
    [preview.roles, mode, picks, start, favourites, tapSong, tapStar],
  );

  return (
    <View style={layout.screen}>
      <FlatList
        data={songs}
        keyExtractor={songKey}
        // Draw only what's near the screen: a playlist can have 2,000 songs.
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        overScrollMode="never"
        contentContainerStyle={{ flexGrow: 1 }}
        ListHeaderComponent={
          <>
            <ScreenTop title={roomMs.value === null ? "Trip music" : `${minutes(roomMs.value)} to fill`} line={fillLine(roomMs, preview)} />
            <Band width={width} filled={filled} />
            <View style={layout.sheet}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Text numberOfLines={2} style={[styles.songName, { flex: 1, fontSize: 22, fontWeight: "700" }]}>
                  {name || "Playlist"}
                </Text>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => Linking.openURL(`https://open.spotify.com/playlist/${id}`)}
                  style={{ paddingVertical: 14 }}
                >
                  <Text style={styles.link}>Open Spotify</Text>
                </Pressable>
              </View>
              <ModeTabs value={mode} onPick={setMode} />
              <Note>{MODES.find((m) => m.id === mode)?.help}</Note>
              {preview.leftOut > 0 && (
                <Text style={list.warning}>
                  {preview.leftOut === 1 ? "1 song doesn't fit" : `${preview.leftOut} songs don't fit`} at the moment.
                </Text>
              )}
              {!tracks && <Note>Loading songs…</Note>}
              {tracks?.status === 404 && <Note>Spotify-made playlists can&apos;t be used.</Note>}
              {tracks && !tracks.ok && tracks.status !== 404 && (
                <Note>Couldn&apos;t load the songs: {errorText(tracks)}</Note>
              )}
              {tracks?.ok && songs.length === 0 && <Note>This playlist has no playable songs.</Note>}
            </View>
          </>
        }
        renderItem={renderSong}
        ListFooterComponentStyle={list.footer}
        ListFooterComponent={songs.length > 0 ? <Note>Song details are provided by Spotify.</Note> : <View />}
      />
      <ClockCover />

      <View style={[list.bottom, { paddingBottom: Math.max(20, insets.bottom + 8) }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.note}>When you arrive</Text>
            <Text style={styles.body}>{arrivalTitle(ending ?? saved)}</Text>
          </View>
          <Button title="Change" onPress={() => setAsking(true)} kind="quiet" height={48} disabled={starting} />
        </View>
        {problem && <Note>{problem}</Note>}
        <Button title="Start the music" onPress={begin} busy={starting} disabled={!ready} />
      </View>

      <ArrivalChoice visible={asking} value={ending ?? saved} onPick={setEnding} onClose={() => setAsking(false)} />
    </View>
  );
}

/** Under the heading: how the time is filled, or why that isn't known yet. */
function fillLine(room: Room, { chosenMs, favouriteMs, shuffleMs }: ReturnType<typeof planPreview>): string {
  if (room.value === null) {
    if (room.error) return `Can't check your trip: ${room.error}`;
    if (!room.loaded) return "Checking your trip…";
    return room.trip
      ? "Start navigation in Maps to see how much music fits."
      : "Start a trip first, to see how much music fits.";
  }
  return [
    chosenMs > 0 && `${minutes(chosenMs)} chosen`,
    shuffleMs > 0 && `${minutes(shuffleMs)} shuffled`,
    favouriteMs > 0 && `${minutes(favouriteMs)} of favourites`,
  ]
    .filter(Boolean)
    .join(", ");
}

function ModeTabs({ value, onPick }: { value: DriveMode; onPick: (mode: DriveMode) => void }) {
  const { colors, radius, fonts } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: "row", padding: 4, borderRadius: radius.mode, backgroundColor: colors.field }}
    >
      {MODES.map((m) => {
        const chosen = m.id === value;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            onPress={() => onPick(m.id)}
            style={{
              flex: 1,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.small,
              backgroundColor: chosen ? colors.chosen : undefined,
            }}
          >
            <Text style={{ color: chosen ? colors.chosenText : colors.text, fontFamily: fonts.semi, fontSize: 16 }}>{m.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type SongRowProps = {
  uri: string;
  name: string;
  artist: string;
  durationMs: number;
  role: "chosen" | "favourite" | "left out" | null;
  /** Place among the picked songs; 0 if it isn't one. */
  number: number;
  isStart: boolean;
  starred: boolean;
  tappable: boolean;
  onTap: (uri: string) => void;
  onStar: (uri: string) => void;
};

const SongRow = memo(function SongRow(p: SongRowProps) {
  const styles = useStyles();
  const list = useListStyles();
  const { colors } = useTheme();
  const label = p.isStart ? "▶ " : p.number > 0 ? `${p.number}. ` : "";
  return (
    <View style={list.row}>
      <View style={[list.song, p.role === "chosen" && list.chosen]}>
        <Pressable
          onPress={() => p.onTap(p.uri)}
          disabled={!p.tappable}
          accessibilityRole={p.tappable ? "button" : undefined}
          accessibilityState={{ selected: p.role !== null && p.role !== "left out" }}
          style={({ pressed }) => ({ flex: 1, justifyContent: "center", minHeight: 52, opacity: pressed ? 0.6 : 1 })}
        >
          <Text numberOfLines={1} style={styles.songName}>
            {label}
            {p.name}
          </Text>
          <Text numberOfLines={1} style={styles.songLine}>
            {p.artist}, {songLength(p.durationMs)}
            {p.role === "left out" && <Text style={{ color: colors.warn }}> · doesn&apos;t fit</Text>}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => p.onStar(p.uri)}
          accessibilityRole="switch"
          accessibilityLabel={`Favourite: ${p.name}`}
          accessibilityState={{ checked: p.starred }}
          style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="star" size={32} color={p.starred ? colors.starOutline : colors.off} fill={p.starred ? colors.star : "none"} />
        </Pressable>
      </View>
    </View>
  );
});

const songKey = (song: Track) => song.uri;

function toggled(list: string[], uri: string): string[] {
  return list.includes(uri) ? list.filter((u) => u !== uri) : [...list, uri];
}

const useListStyles = themedStyles(({ colors, radius, fonts }) =>
  StyleSheet.create({
    row: { paddingHorizontal: 14, paddingTop: 2, backgroundColor: colors.sheet },
    song: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, borderRadius: radius.small },
    chosen: { backgroundColor: colors.field },
    // Fills the rest of the screen under a short list.
    footer: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 14, backgroundColor: colors.sheet },
    warning: { color: colors.warn, fontFamily: fonts.semi, fontSize: 15 },
    bottom: {
      gap: 12,
      paddingTop: 12,
      paddingHorizontal: 24,
      backgroundColor: colors.sheet,
      borderTopWidth: 2,
      borderTopColor: colors.line,
    },
  }),
);
