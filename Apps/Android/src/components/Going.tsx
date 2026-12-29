// The trip under way: what's playing, what's next and what happens on arrival.
// All of it lives on the server, so restarting the app doesn't interrupt it.
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { ArrivalChoice, arrivalTitle } from "@/components/ArrivalChoice";
import { NowPlaying } from "@/components/NowPlaying";
import { Button, Note, Row, Section, styles } from "@/components/ui";
import { drive, errorText, type DriveEnding, type DriveMusicStatus } from "@/lib/api";
import { useSettings } from "@/lib/settings";

type Props = {
  music: DriveMusicStatus;
  onMusic: (status: DriveMusicStatus) => void;
  onChangeMusic: () => void;
};

export function Going({ music, onMusic, onChangeMusic }: Props) {
  const { baseUrl } = useSettings();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<"stop" | "ending" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function stop() {
    setBusy("stop");
    setProblem(null);
    const res = await drive.stopMusic(baseUrl);
    if (res.ok && res.body && typeof res.body === "object") onMusic(res.body);
    else setProblem(`Couldn't stop: ${errorText(res)}`);
    setBusy(null);
  }

  async function pick(ending: DriveEnding) {
    setBusy("ending");
    setProblem(null);
    const res = await drive.setEnding(baseUrl, ending);
    if (res.ok && res.body && typeof res.body === "object") {
      onMusic(res.body);
      setAsking(false);
    } else setProblem(`Couldn't change it: ${errorText(res)}`);
    setBusy(null);
  }

  return (
    <>
      <Section title="Playing now">
        <NowPlaying />
        <Row label="Up next" value={music.next ?? "Chosen near the end of this song"} />
        <Row label="Playlist" value={music.playlist} />
        <Row label="Songs queued" value={String(music.songsQueued ?? 0)} />
        {!!music.favourites && <Row label="Favourites to end on" value={String(music.favourites)} />}
        <Note>{music.note}</Note>
        {music.lastError && <Note>Last problem: {music.lastError}</Note>}
        <Button title="Add a song" onPress={() => router.push("/add-song")} secondary />
      </Section>

      <Section title="When you arrive">
        <Text style={styles.body}>{arrivalTitle(music.ending)}</Text>
        <Button title="Change" onPress={() => setAsking(true)} secondary />
      </Section>

      <View style={{ gap: 8 }}>
        {problem && !asking && <Note>{problem}</Note>}
        <Button title="Choose different music" onPress={onChangeMusic} secondary />
        <Button title="Stop the music" onPress={stop} busy={busy === "stop"} secondary />
      </View>

      <ArrivalChoice
        visible={asking}
        value={music.ending}
        onPick={pick}
        onClose={() => setAsking(false)}
        disabled={busy !== null}
        problem={problem}
      />
    </>
  );
}
