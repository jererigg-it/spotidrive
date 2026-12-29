// "Choose music": leads to the playlists, then shows what your DJ on the server
// is doing, with a Stop button. Like the trip, all of its state lives on the
// backend, so restarting the app doesn't interrupt it.
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Note, Row, Section, colors, styles } from "@/components/ui";
import {
  drive,
  errorText,
  type ApiResult,
  type DriveEnding,
  type DriveMusicStatus,
} from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { usePolling } from "@/lib/usePolling";

const REFRESH_MS = 10_000; // asks our backend only, not Spotify

// For the test trips: compare these, then keep one.
const ENDINGS: { id: DriveEnding; title: string; detail: string }[] = [
  { id: "pause", title: "Stop after the last song", detail: "Even if you haven't arrived yet." },
  { id: "continue", title: "Keep playing", detail: "Spotify carries on with its own songs." },
  {
    id: "arrive",
    title: "Stop once I've arrived",
    detail: "Whatever is playing finishes first.",
  },
  {
    id: "arrive-quick",
    title: "Stop once I've arrived, skip extras",
    detail: "Same, but a Spotify song that has only just started is cut off.",
  },
];

export function MusicStep() {
  const { baseUrl } = useSettings();
  const [result, setResult] = useState<ApiResult<DriveMusicStatus> | null>(null);
  const [stopping, setStopping] = useState(false);
  const [saving, setSaving] = useState<DriveEnding | null>(null);
  const [showEndings, setShowEndings] = useState(false); // hidden, so Maps stays in reach

  usePolling(async () => setResult(await drive.musicStatus(baseUrl)), REFRESH_MS);

  async function stop() {
    setStopping(true);
    setResult(await drive.stopMusic(baseUrl));
    setStopping(false);
  }

  async function choose(ending: DriveEnding) {
    setSaving(ending);
    setResult(await drive.setEnding(baseUrl, ending));
    setSaving(null);
  }

  const status = result?.ok ? (result.body as DriveMusicStatus) : null;

  return (
    <Section title="3 · Choose music">
      {result && !result.ok && <Note>Can&apos;t check the music: {errorText(result)}</Note>}
      {status?.result && <Note>{status.result}.</Note>}
      {status && !status.active && (
        <Note>
          {status.note ? `Last trip: ${status.note}. ` : ""}
          Once Maps is navigating, pick a playlist before you set off, then press play in
          Spotify.
        </Note>
      )}
      {status && (
        <Button
          title={status.active ? "Choose a different playlist" : "Choose a playlist"}
          onPress={() => router.navigate("/spotify")}
          secondary={status.active}
        />
      )}
      {status?.active && (
        <>
          <Row label="Playlist" value={status.playlist} />
          <Row label="Status" value={status.note} />
          <Row label="Next song" value={status.next ?? "Chosen near the end of this one"} />
          <Row label="Songs queued" value={String(status.songsQueued)} />
          {!!status.favourites && <Row label="Favourites to end on" value={String(status.favourites)} />}
          {status.lastError && <Note>Last problem: {status.lastError}</Note>}
          <Button title="Stop the music" onPress={stop} busy={stopping} secondary />
        </>
      )}
      {status && (
        <Button
          title={showEndings ? "Hide choices" : "After the last song…"}
          onPress={() => setShowEndings(!showEndings)}
          secondary
        />
      )}
      {status && showEndings && (
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          <Text style={styles.label}>After the last song</Text>
          {ENDINGS.map((e) => {
            const chosen = (saving ?? status.ending) === e.id;
            return (
              <Pressable
                key={e.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen, disabled: saving !== null }}
                disabled={saving !== null}
                onPress={() => choose(e.id)}
                style={({ pressed }) => ({
                  padding: 12,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: chosen ? colors.accent : colors.border,
                  opacity: pressed || (saving !== null && !chosen) ? 0.6 : 1,
                })}
              >
                <Text style={{ color: colors.text, fontWeight: chosen ? "600" : "400" }}>
                  {chosen ? "● " : "○ "}
                  {e.title}
                </Text>
                <Text style={styles.note}>{e.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Section>
  );
}
