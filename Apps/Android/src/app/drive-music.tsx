// Opened by tapping a playlist: choose how it's used. Shuffle it, play it in
// order from a song you tap, or pick songs. Favourites (★) are kept for the end.
// This screen only previews what fits; the DJ on the server makes the real choices.
import { router, Stack, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Linking, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Note, colors, styles } from "@/components/ui";
import {
  drive,
  errorText,
  formatSeconds,
  spotify,
  type ApiResult,
  type DriveMode,
  type SearchHit,
} from "@/lib/api";
import { planPreview } from "@/lib/planPreview";
import { useSettings } from "@/lib/settings";
import { usePolling } from "@/lib/usePolling";

const ROOM_REFRESH_MS = 30_000; // each check asks Spotify what's playing
// The time is shown in minutes, so smaller changes aren't worth redrawing for.
const ROOM_STEP_MS = 30_000;
const GOLD = "#D97706";

const MODES: { id: DriveMode; title: string; help: string }[] = [
  { id: "shuffle", title: "Shuffle", help: "Random songs from the whole playlist." },
  {
    id: "order",
    title: "In order",
    help: "Tap the song to start from. Highlighted songs fit your trip.",
  },
  { id: "pick", title: "Pick songs", help: "Tap songs in the order you want to hear them." },
];

export default function DriveMusicScreen() {
  const { baseUrl } = useSettings();
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const insets = useSafeAreaInsets();

  const [tracks, setTracks] = useState<ApiResult<SearchHit[]> | null>(null);
  const [mode, setMode] = useState<DriveMode>("shuffle");
  const [start, setStart] = useState<string | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [showSongs, setShowSongs] = useState(false); // shuffle hides the list until asked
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

  // A playlist can hold the same song twice; one bar is enough.
  const songs = useMemo(() => {
    const all = tracks?.ok && Array.isArray(tracks.body) ? tracks.body : [];
    return [...new Map(all.map((t) => [t.uri, t])).values()];
  }, [tracks]);
  const longest = useMemo(() => Math.max(1, ...songs.map((s) => s.duration_ms)), [songs]);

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
    const res = await drive.startMusic(baseUrl, {
      playlistId: id,
      name,
      mode,
      start: mode === "order" ? start : undefined,
      picks: mode === "pick" ? picks : undefined,
      favourites,
    });
    setStarting(false);
    if (res.ok) router.navigate("/");
    else setProblem(errorText(res));
  }

  const ready =
    songs.length > 0 &&
    (mode === "shuffle" ||
      (mode === "order" && start !== null) ||
      (mode === "pick" && picks.length + favourites.length > 0));
  const listed = mode !== "shuffle" || showSongs ? songs : NO_SONGS;

  // Kept the same between redraws, so only bars that changed are drawn again.
  const renderSong = useCallback(
    ({ item }: { item: SearchHit }) => (
      <SongBar
        uri={item.uri}
        name={item.name}
        artist={item.artist}
        durationMs={item.duration_ms}
        share={item.duration_ms / longest}
        role={preview.roles.get(item.uri) ?? null}
        number={mode === "pick" ? picks.indexOf(item.uri) + 1 : 0}
        isStart={mode === "order" && item.uri === start}
        starred={favourites.includes(item.uri)}
        tappable={mode !== "shuffle"}
        onTap={tapSong}
        onStar={tapStar}
      />
    ),
    [longest, preview.roles, mode, picks, start, favourites, tapSong, tapStar],
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: name || "Trip music" }} />
      <FlatList
        data={listed}
        keyExtractor={songKey}
        // Draw only what's near the screen: a playlist can have 2,000 songs.
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 4 }}>
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(`https://open.spotify.com/playlist/${id}`)}
            >
              <Text style={{ color: colors.accent, fontWeight: "600" }}>Open in Spotify ↗</Text>
            </Pressable>
            <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 8 }}>
              {MODES.map((m) => (
                <Pressable
                  key={m.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: m.id === mode }}
                  onPress={() => setMode(m.id)}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    paddingVertical: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: m.id === mode ? colors.accent : colors.border,
                    backgroundColor: m.id === mode ? colors.accent : colors.card,
                  }}
                >
                  <Text
                    style={{
                      color: m.id === mode ? colors.accentText : colors.text,
                      fontWeight: "600",
                    }}
                  >
                    {m.title}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Note>{MODES.find((m) => m.id === mode)?.help}</Note>

            <Budget room={roomMs} preview={preview} />

            <View style={[styles.card, { gap: 4 }]}>
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                <Text style={{ color: GOLD }}>★</Text> Favourites end your trip
              </Text>
              <Note>
                Star the songs you want to arrive to. They&apos;re kept for the end, however long
                the trip turns out to be, and shuffled songs fill the time before them. If the
                trip gets too short for them all, as many as possible still play.
              </Note>
            </View>

            {mode === "shuffle" && songs.length > 0 && (
              <Button
                title={showSongs ? "Hide songs" : "Choose favourites"}
                onPress={() => setShowSongs(!showSongs)}
                secondary
              />
            )}
            {!tracks && <Note>Loading songs…</Note>}
            {tracks?.status === 404 && <Note>Spotify-made playlists can&apos;t be used.</Note>}
            {tracks && !tracks.ok && tracks.status !== 404 && (
              <Note>Couldn&apos;t load the songs: {errorText(tracks)}</Note>
            )}
            {tracks?.ok && songs.length === 0 && <Note>This playlist has no playable songs.</Note>}
          </View>
        }
        renderItem={renderSong}
        ListFooterComponent={
          listed.length > 0 ? <Note>Song details are provided by Spotify.</Note> : undefined
        }
      />

      <View
        style={{
          padding: 16,
          paddingBottom: 16 + insets.bottom,
          gap: 8,
          backgroundColor: colors.card,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        {problem && <Text style={{ color: colors.bad }}>Couldn&apos;t start: {problem}</Text>}
        <Button title="Start the music" onPress={begin} busy={starting} disabled={!ready} />
      </View>
    </View>
  );
}

type RoomNow = {
  value: number | null;
  overlapMs: number;
  trip: boolean;
  error: string | null;
  loaded: boolean;
};

/** How much music still fits, asked every 30 s while this screen is showing. */
function useRoom(baseUrl: string): RoomNow {
  const [room, setRoom] = useState<RoomNow>({
    value: null,
    overlapMs: 0,
    trip: false,
    error: null,
    loaded: false,
  });

  usePolling(async () => {
    const res = await drive.room(baseUrl);
    setRoom((before) => {
      if (!res.ok || !res.body || typeof res.body !== "object") {
        return { ...before, error: errorText(res) };
      }
      const { trip, roomMs, overlapMs } = res.body;
      const value = roomMs === null ? null : Math.round(roomMs / ROOM_STEP_MS) * ROOM_STEP_MS;
      const same =
        before.loaded &&
        before.error === null &&
        before.value === value &&
        before.trip === trip &&
        before.overlapMs === overlapMs;
      return same ? before : { value, overlapMs, trip, error: null, loaded: true };
    });
  }, ROOM_REFRESH_MS);
  return room;
}

/** The bar at the top: your songs, then shuffle, then favourites. */
function Budget({ room, preview }: { room: RoomNow; preview: ReturnType<typeof planPreview> }) {
  if (room.value === null) {
    return (
      <Note>
        {room.error
          ? `Can't check your trip: ${room.error}`
          : !room.loaded
            ? "Checking your trip…"
            : room.trip
              ? "Start navigation in Maps to see how much music fits."
              : "Create a trip on the Trip tab first, to see how much music fits."}
      </Note>
    );
  }
  const { chosenMs, favouriteMs, shuffleMs, leftOut } = preview;
  const parts = [
    chosenMs > 0 && `${minutes(chosenMs)} chosen`,
    shuffleMs > 0 && `${minutes(shuffleMs)} shuffled`,
    favouriteMs > 0 && `${minutes(favouriteMs)} of favourites`,
  ].filter(Boolean);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: "700" }}>
        {minutes(room.value)} to fill
      </Text>
      <View
        style={{
          flexDirection: "row",
          height: 14,
          borderRadius: 7,
          overflow: "hidden",
          backgroundColor: colors.border,
        }}
      >
        <View style={{ flex: chosenMs, backgroundColor: colors.accent }} />
        <View style={{ flex: shuffleMs, backgroundColor: colors.border }} />
        <View style={{ flex: favouriteMs, backgroundColor: GOLD }} />
      </View>
      <Note>{parts.join(" · ")}</Note>
      {leftOut > 0 && (
        <Text style={{ color: colors.warn, fontSize: 13 }}>
          {leftOut === 1 ? "1 song doesn't fit" : `${leftOut} songs don't fit`} at the moment.
        </Text>
      )}
    </View>
  );
}

type SongBarProps = {
  uri: string;
  name: string;
  artist: string;
  durationMs: number;
  /** Length compared with the longest song, 0 to 1. */
  share: number;
  role: "chosen" | "favourite" | "left out" | null;
  /** Place among the picked songs; 0 if it isn't one. */
  number: number;
  isStart: boolean;
  starred: boolean;
  tappable: boolean;
  onTap: (uri: string) => void;
  onStar: (uri: string) => void;
};

/** One song as a bar: the longer the song, the longer the bar. */
const SongBar = memo(function SongBar(p: SongBarProps) {
  const { role } = p;
  const colour =
    role === "chosen" ? colors.accent : role === "favourite" ? GOLD : colors.border;
  const label = p.isStart ? "▶ " : p.number > 0 ? `${p.number}. ` : "";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Pressable
        onPress={() => p.onTap(p.uri)}
        disabled={!p.tappable}
        accessibilityRole={p.tappable ? "button" : undefined}
        accessibilityState={{ selected: role !== null }}
        style={({ pressed }) => ({ flex: 1, gap: 4, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: colors.text,
              fontWeight: role === "chosen" || role === "favourite" ? "600" : "400",
            }}
          >
            {label}
            {p.name} <Text style={{ color: colors.muted }}>· {p.artist}</Text>
          </Text>
          <Text style={styles.note}>
            {role === "left out" ? "doesn't fit" : formatSeconds(p.durationMs / 1000)}
          </Text>
        </View>
        <View
          style={{
            width: `${Math.round(p.share * 100)}%`,
            height: 10,
            borderRadius: 5,
            backgroundColor: colour,
          }}
        />
      </Pressable>
      <Pressable
        onPress={() => p.onStar(p.uri)}
        accessibilityRole="switch"
        accessibilityLabel={`Favourite: ${p.name}`}
        accessibilityState={{ checked: p.starred }}
        style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ fontSize: 24, color: p.starred ? GOLD : colors.muted }}>
          {p.starred ? "★" : "☆"}
        </Text>
      </Pressable>
    </View>
  );
});

const NO_SONGS: SearchHit[] = [];
const songKey = (song: SearchHit) => song.uri;

function toggled(list: string[], uri: string): string[] {
  return list.includes(uri) ? list.filter((u) => u !== uri) : [...list, uri];
}

function minutes(ms: number): string {
  const total = Math.round(ms / 60_000);
  return total < 1 ? "under a minute" : `${total} min`;
}
