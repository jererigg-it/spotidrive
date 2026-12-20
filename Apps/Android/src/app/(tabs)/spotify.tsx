// Spotify tab: calls Jerry's /spotify/api routes as they are today.
// Note: those routes read the Spotify tokens from cookies set by the login
// callback on 127.0.0.1, so from the phone they'll answer 401 until the
// phone has its own way to log in. That's expected for now.
import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Button, Field, Note, ResponseView, Section, colors, styles } from "@/components/ui";
import {
  SPOTIFY_MANAGE_APPS_URL,
  formatSeconds,
  spotify,
  spotifyWebUrl,
  type ApiResult,
  type PlaylistSummary,
  type SearchHit,
} from "@/lib/api";
import { useSettings } from "@/lib/settings";

// A long playlist can have up to 2,000 tracks; rendering them all in a
// ScrollView is slow, so only the first ones are listed (totals cover all).
const MAX_SHOWN_TRACKS = 100;

export default function SpotifyScreen() {
  const { baseUrl } = useSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<ApiResult | null>(null);
  const [track, setTrack] = useState("");
  const [artist, setArtist] = useState("");
  const [search, setSearch] = useState<ApiResult<SearchHit[]> | null>(null);
  const [queued, setQueued] = useState<ApiResult | null>(null);
  const [filter, setFilter] = useState("");
  const [lists, setLists] = useState<ApiResult<PlaylistSummary[]> | null>(null);
  const [picked, setPicked] = useState<PlaylistSummary | null>(null);
  const [tracks, setTracks] = useState<ApiResult<SearchHit[]> | null>(null);
  const [loggedOut, setLoggedOut] = useState<ApiResult | null>(null);

  async function run<T>(key: string, fn: () => Promise<T>) {
    setBusy(key);
    try {
      return await fn();
    } finally {
      setBusy(null);
    }
  }

  const queue = (uri: string) =>
    run("queue", async () => setQueued(await spotify.queue(baseUrl, uri)));

  function pick(p: PlaylistSummary) {
    setPicked(p);
    setTracks(null);
    run("tracks", async () => setTracks(await spotify.playlistTracks(baseUrl, p.id)));
  }

  function disconnect() {
    run("logout", async () => {
      const res = await spotify.logout(baseUrl);
      setLoggedOut(res);
      if (res.ok) {
        // Nothing shown from Spotify should outlive the disconnect.
        setPlaying(null);
        setSearch(null);
        setQueued(null);
        setLists(null);
        setPicked(null);
        setTracks(null);
      }
    });
  }

  const hits = search?.ok && Array.isArray(search.body) ? search.body : [];
  const playlists = lists?.ok && Array.isArray(lists.body) ? lists.body : [];
  const trackList = tracks?.ok && Array.isArray(tracks.body) ? tracks.body : [];
  const totalSeconds = trackList.reduce((sum, t) => sum + t.duration_ms, 0) / 1000;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Section title="Sign-in">
        <Note>
          These routes use the Spotify tokens stored in cookies by /spotify/api/callback. Logging in
          on the PC browser doesn&apos;t give the phone those cookies, so expect HTTP 401 here until
          the phone can log in itself.
        </Note>
      </Section>

      <Section title="Now playing">
        <Button
          title="GET /spotify/api/playing"
          onPress={() => run("playing", async () => setPlaying(await spotify.playing(baseUrl)))}
          busy={busy === "playing"}
        />
        <ResponseView result={playing} />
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
            onPress={() => pick(p)}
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
          {busy === "tracks" && <Note>Loading tracks…</Note>}
          {tracks?.ok && (
            <Note>
              {trackList.length} playable tracks · {formatSeconds(totalSeconds)} in total
              {trackList.length > MAX_SHOWN_TRACKS ? ` · showing the first ${MAX_SHOWN_TRACKS}` : ""}
            </Note>
          )}
          {trackList.slice(0, MAX_SHOWN_TRACKS).map((t, i) => (
            <TrackRow key={t.uri + i} hit={t} onQueue={() => queue(t.uri)} />
          ))}
          {tracks?.status === 404 && <Note>Spotify-made playlists can&apos;t be used.</Note>}
          {!tracks?.ok && <ResponseView label="Tracks" result={tracks} />}
          <ResponseView label="Queue" result={queued} />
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
          <TrackRow key={h.uri} hit={h} onQueue={() => queue(h.uri)} />
        ))}
        {!picked && <ResponseView label="Queue" result={queued} />}
        {!hits.length && <ResponseView label="Search" result={search} />}
      </Section>

      <Section title="Disconnect Spotify">
        <Note>
          Signs SpotiDrive out of Spotify by deleting the backend&apos;s Spotify cookies. To remove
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
  );
}

function Cover({ uri }: { uri: string | null }) {
  return uri ? (
    <Image source={{ uri }} style={coverStyle} />
  ) : (
    <View style={[coverStyle, { backgroundColor: colors.border }]} />
  );
}

/** One track: cover + name (tap to open in Spotify) and a queue button. */
function TrackRow({ hit, onQueue }: { hit: SearchHit; onQueue: () => void }) {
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
      <Pressable onPress={onQueue} hitSlop={8}>
        <Text style={{ color: colors.accent, fontWeight: "600" }}>+ Queue</Text>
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
