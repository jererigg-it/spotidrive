// Spotify tab: calls Jerry's /spotify/api routes.
// The backend keeps the Spotify tokens itself (data/spotify-tokens.json), so
// after one login from the PC browser on 127.0.0.1 the phone can use them too.
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Button, Field, Note, ResponseView, Section, colors, styles } from "@/components/ui";
import {
  SPOTIFY_MANAGE_APPS_URL,
  errorText,
  formatSeconds,
  spotify,
  spotifyWebUrl,
  type ApiResult,
  type NowPlaying,
  type PlaylistSummary,
  type SearchHit,
} from "@/lib/api";
import { useSettings } from "@/lib/settings";

// How long the "Added to queue" banner stays up.
const TOAST_MS = 2500;

type Toast = { text: string; ok: boolean };

export default function SpotifyScreen() {
  const { baseUrl } = useSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<ApiResult<NowPlaying> | null>(null);
  const [track, setTrack] = useState("");
  const [artist, setArtist] = useState("");
  const [search, setSearch] = useState<ApiResult<SearchHit[]> | null>(null);
  const [queuing, setQueuing] = useState<string | null>(null); // uri being added
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [filter, setFilter] = useState("");
  const [lists, setLists] = useState<ApiResult<PlaylistSummary[]> | null>(null);
  const [picked, setPicked] = useState<PlaylistSummary | null>(null);
  const [loggedOut, setLoggedOut] = useState<ApiResult | null>(null);

  async function run<T>(key: string, fn: () => Promise<T>) {
    setBusy(key);
    try {
      return await fn();
    } finally {
      setBusy(null);
    }
  }

  // Don't leave a timer running if the screen goes away.
  useEffect(() => () => clearTimeout(toastTimer.current ?? undefined), []);

  function showToast(t: Toast) {
    clearTimeout(toastTimer.current ?? undefined);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }

  async function queue(hit: SearchHit) {
    if (queuing) return; // one at a time, so repeated taps don't queue twice
    setQueuing(hit.uri);
    try {
      const res = await spotify.queue(baseUrl, hit.uri);
      if (res.ok) {
        showToast({ text: `Added to queue: ${hit.name}`, ok: true });
      } else {
        showToast({ text: `Couldn't queue: ${errorText(res)}`, ok: false });
      }
    } finally {
      setQueuing(null);
    }
  }

  function disconnect() {
    run("logout", async () => {
      const res = await spotify.logout(baseUrl);
      setLoggedOut(res);
      if (res.ok) {
        // Nothing shown from Spotify should outlive the disconnect.
        setPlaying(null);
        setSearch(null);
        setToast(null);
        setLists(null);
        setPicked(null);
      }
    });
  }

  const hits = search?.ok && Array.isArray(search.body) ? search.body : [];
  const playlists = lists?.ok && Array.isArray(lists.body) ? lists.body : [];

  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Section title="Sign-in">
        <Note>
          Log in once from the PC browser at http://127.0.0.1:3000/spotify/api/login. The backend
          keeps the tokens, so this phone uses the same login. HTTP 401 here means nobody is logged
          in (or you disconnected).
        </Note>
      </Section>

      <Section title="Now playing">
        <Button
          title="What's playing?"
          onPress={() => run("playing", async () => setPlaying(await spotify.playing(baseUrl)))}
          busy={busy === "playing"}
        />
        <NowPlayingView result={playing} />
      </Section>

      <Section title="Playlists">
        <Field label="Name contains (optional)" value={filter} onChangeText={setFilter} />
        <Button
          title="Load playlists"
          onPress={() =>
            run("lists", async () => setLists(await spotify.playlists(baseUrl, filter.trim())))
          }
          busy={busy === "lists"}
        />
        {playlists.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => setPicked(p)}
            style={({ pressed }) => [rowStyle, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Cover uri={p.image} />
            <View style={{ flex: 1 }}>
              <Text style={titleStyle(picked?.id === p.id)} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={styles.note}>{p.tracks} tracks</Text>
            </View>
          </Pressable>
        ))}
        {!playlists.length && <ResponseView label="Playlists" result={lists} />}
        {lists?.ok && !playlists.length && <Note>No playlists match.</Note>}
      </Section>

      {picked && (
        <Section title={picked.name}>
          <SpotifyLink url={`https://open.spotify.com/playlist/${picked.id}`} />
          <Button
            title="Use for this drive"
            onPress={() =>
              router.push({ pathname: "/drive-music", params: { id: picked.id, name: picked.name } })
            }
          />
        </Section>
      )}

      <Section title="Search & queue">
        <Field label="Track" value={track} onChangeText={setTrack} autoCapitalize="words" />
        <Field label="Artist" value={artist} onChangeText={setArtist} autoCapitalize="words" />
        <Button
          title="Search"
          onPress={() =>
            run("search", async () => setSearch(await spotify.search(baseUrl, track, artist)))
          }
          busy={busy === "search"}
          disabled={!track.trim() || !artist.trim()}
        />
        {hits.map((h) => (
          <TrackRow
            key={h.uri}
            hit={h}
            onQueue={() => queue(h)}
            adding={queuing === h.uri}
            locked={queuing !== null}
          />
        ))}
        {!hits.length && <ResponseView label="Search" result={search} />}
      </Section>

      <Section title="Disconnect Spotify">
        <Note>
          Signs SpotiDrive out of Spotify by deleting the backend&apos;s saved tokens. To remove
          SpotiDrive&apos;s access completely, also remove it from your Spotify account&apos;s apps
          page.
        </Note>
        <Button title="Disconnect" onPress={disconnect} busy={busy === "logout"} />
        <Button
          title="Open Spotify's apps page"
          secondary
          onPress={() => Linking.openURL(SPOTIFY_MANAGE_APPS_URL)}
        />
        <ResponseView label="Logout" result={loggedOut} />
      </Section>

      <Note>Track names, playlists and cover art are provided by Spotify.</Note>
    </ScrollView>
    {toast && (
      // Floats over the bottom of the screen; tap to dismiss early.
      <Pressable
        onPress={() => setToast(null)}
        accessibilityLiveRegion="polite"
        style={{
          position: "absolute",
          left: 16,
          right: 16,
          bottom: 16,
          backgroundColor: toast.ok ? colors.text : colors.bad,
          borderRadius: 10,
          paddingVertical: 12,
          paddingHorizontal: 16,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "500" }} numberOfLines={2}>
          {toast.ok ? "✓ " : ""}
          {toast.text}
        </Text>
      </Pressable>
    )}
    </View>
  );
}

/** Name, artist, album and progress of what's playing (or why there's nothing). */
function NowPlayingView({ result }: { result: ApiResult<NowPlaying> | null }) {
  if (!result) return null;
  if (result.status === 204) return <Note>Nothing is playing on Spotify right now.</Note>;
  if (!result.ok || typeof result.body !== "object" || result.body === null) {
    return <ResponseView result={result} />;
  }

  const { item, is_playing, progress_ms } = result.body;
  if (!item) return <Note>Spotify is playing something we can&apos;t show (probably an ad).</Note>;

  const artist = item.artists?.map((a) => a.name).join(", ") ?? "Podcast episode";
  const progress = progress_ms == null ? "–" : formatSeconds(progress_ms / 1000);
  return (
    <Pressable
      onPress={() => Linking.openURL(spotifyWebUrl(item.uri))}
      style={({ pressed }) => [rowStyle, { opacity: pressed ? 0.6 : 1 }]}
      accessibilityHint="Opens in Spotify"
    >
      <Cover uri={item.album?.images.at(-1)?.url ?? null} />
      <View style={{ flex: 1 }}>
        <Text style={titleStyle(false)} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.note} numberOfLines={1}>
          {artist}
          {item.album ? ` · ${item.album.name}` : ""}
        </Text>
        <Text style={styles.note}>
          {is_playing ? "Playing" : "Paused"} · {progress} / {formatSeconds(item.duration_ms / 1000)}
        </Text>
      </View>
    </Pressable>
  );
}

function Cover({ uri }: { uri: string | null }) {
  return uri ? (
    // "resize" loads the picture at the size it's shown, not its full size.
    <Image source={{ uri }} style={coverStyle} resizeMethod="resize" />
  ) : (
    <View style={[coverStyle, { backgroundColor: colors.border }]} />
  );
}

/** One track: cover + name (tap to open in Spotify) and a queue button. */
function TrackRow({
  hit,
  onQueue,
  adding,
  locked,
}: {
  hit: SearchHit;
  onQueue: () => void;
  adding: boolean; // this track is being added right now
  locked: boolean; // some track is being added: ignore taps until it's done
}) {
  return (
    <View style={rowStyle}>
      <Pressable
        onPress={() => Linking.openURL(spotifyWebUrl(hit.uri))}
        style={({ pressed }) => [rowStyle, { flex: 1, opacity: pressed ? 0.6 : 1 }]}
        accessibilityHint="Opens in Spotify"
      >
        <Cover uri={hit.img} />
        <View style={{ flex: 1 }}>
          <Text style={titleStyle(false)} numberOfLines={1}>
            {hit.name}
          </Text>
          <Text style={styles.note} numberOfLines={1}>
            {hit.artist} · {formatSeconds(hit.duration_ms / 1000)}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={onQueue}
        disabled={locked}
        hitSlop={8}
        style={({ pressed }) => ({ opacity: pressed || (locked && !adding) ? 0.4 : 1 })}
      >
        <Text style={{ color: colors.accent, fontWeight: "600" }}>
          {adding ? "Adding…" : "+ Queue"}
        </Text>
      </Pressable>
    </View>
  );
}

function SpotifyLink({ url }: { url: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url)}>
      <Text style={{ color: colors.accent, fontWeight: "600" }}>Open in Spotify ↗</Text>
    </Pressable>
  );
}

const rowStyle = { flexDirection: "row", gap: 10, alignItems: "center" } as const;
const coverStyle = { width: 44, height: 44, borderRadius: 4 } as const;
const titleStyle = (selected: boolean) =>
  ({ color: selected ? colors.accent : colors.text, fontWeight: "500" }) as const;
