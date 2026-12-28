// "Drive music": shows what the DJ on the PC is doing, with a Stop button.
// It's started from a playlist on the Spotify tab. Like the trip, all of its
// state lives on the backend, so restarting the app doesn't interrupt it.
import { useCallback, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Button, Note, Row, Section, colors, styles } from "@/components/ui";
import {
  drive,
  errorText,
  type ApiResult,
  type DriveEnding,
  type DriveMusicStatus,
} from "@/lib/api";
import { useSettings } from "@/lib/settings";

const REFRESH_MS = 10_000; // asks our backend only, not Spotify

// For the test drives: compare these, then keep one.
const ENDINGS: { id: DriveEnding; title: string; detail: string }[] = [
  { id: "pause", title: "Stop after the last song", detail: "Even if you're still driving." },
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

export function DriveMusic() {
  const { baseUrl } = useSettings();
  const [result, setResult] = useState<ApiResult<DriveMusicStatus> | null>(null);
  const [stopping, setStopping] = useState(false);
  const [saving, setSaving] = useState<DriveEnding | null>(null);

  // Refresh only while this tab is showing.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      async function load() {
        const res = await drive.musicStatus(baseUrl);
        if (!cancelled) setResult(res);
      }
      void load();
      const timer = setInterval(() => void load(), REFRESH_MS);
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        cancelled = true;
        clearInterval(timer);
        sub.remove();
      };
    }, [baseUrl]),
  );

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
    <Section title="4 · Drive music">
      {result && !result.ok && <Note>Can&apos;t check the music: {errorText(result)}</Note>}
      {status?.result && <Note>{status.result}.</Note>}
      {status && !status.active && (
        <Note>
          {status.note ? `Last drive: ${status.note}. ` : ""}
          Create a trip, then pick a playlist on the Spotify tab and tap &quot;Use for this
          drive&quot;.
        </Note>
      )}
      {status?.active && (
        <>
          <Row label="Playlist" value={status.playlist} />
          <Row label="Status" value={status.note} />
          <Row label="Next song" value={status.next ?? "Chosen near the end of this one"} />
          <Row label="Songs queued" value={String(status.songsQueued)} />
          {!!status.favourites && <Row label="Favourites to end on" value={String(status.favourites)} />}
          {status.lastError && <Note>Last problem: {status.lastError}</Note>}
          <Button title="Stop drive music" onPress={stop} busy={stopping} secondary />
        </>
      )}
      {status && (
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          <Text style={styles.label}>After the last song (testing: pick one per drive)</Text>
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
