// Spotify tab: calls Jerry's /spotify/api routes as they are today.
// Note: those routes read the Spotify tokens from cookies set by the login
// callback on 127.0.0.1, so from the phone they'll answer 400 until the
// phone has its own way to log in. That's expected for now.
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { Button, Field, Note, ResponseView, Section, colors, styles } from "@/components/ui";
import { spotify, type ApiResult, type SearchHit } from "@/lib/api";
import { useSettings } from "@/lib/settings";

export default function SpotifyScreen() {
  const { baseUrl } = useSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<ApiResult | null>(null);
  const [track, setTrack] = useState("");
  const [artist, setArtist] = useState("");
  const [search, setSearch] = useState<ApiResult<SearchHit[]> | null>(null);
  const [queued, setQueued] = useState<ApiResult | null>(null);

  async function run<T>(key: string, fn: () => Promise<T>) {
    setBusy(key);
    try {
      return await fn();
    } finally {
      setBusy(null);
    }
  }

  const hits = search?.ok && Array.isArray(search.body) ? search.body : [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Section title="Sign-in">
        <Note>
          These routes use the Spotify tokens stored in cookies by /spotify/api/callback. Logging in
          on the PC browser doesn&apos;t give the phone those cookies, so expect HTTP 400 here until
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
          <Pressable
            key={h.uri}
            onPress={() => run("queue", async () => setQueued(await spotify.queue(baseUrl, h.uri)))}
            style={({ pressed }) => [
              { flexDirection: "row", gap: 10, alignItems: "center", opacity: pressed ? 0.6 : 1 },
            ]}
          >
            {h.img ? (
              <Image source={{ uri: h.img }} style={{ width: 44, height: 44, borderRadius: 4 }} />
            ) : (
              <View style={{ width: 44, height: 44, borderRadius: 4, backgroundColor: colors.border }} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "500" }} numberOfLines={1}>
                {h.name}
              </Text>
              <Text style={styles.note} numberOfLines={1}>
                {h.artist} · {h.album}
              </Text>
            </View>
            <Text style={{ color: colors.accent, fontWeight: "600" }}>+ Queue</Text>
          </Pressable>
        ))}
        <ResponseView label="Queue" result={queued} />
        {!hits.length && <ResponseView label="Search" result={search} />}
      </Section>
    </ScrollView>
  );
}
