// The trip under way, and just after arriving: the time left, the songs along the
// way and what's playing. All of it lives on the server, so restarting the app
// doesn't interrupt it.
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Linking, Text, View } from "react-native";
import { ArrivalChoices } from "@/components/ArrivalChoice";
import { Line, PictureScreen, SlideUp, openSettings } from "@/components/Layout";
import { NowPlaying } from "@/components/NowPlaying";
import { Button, Heading, Note, Row, Title, UnderHeading, WhereAndWhen, useStyles } from "@/components/ui";
import { drive, errorText, spotifyWebUrl, type DriveEnding, type DriveMusicStatus, type TripView } from "@/lib/api";
import { minutes } from "@/lib/minutes";
import { useSettings } from "@/lib/settings";
import { songStretches, type Stretch } from "@/lib/songStretches";
import { placeOf, timeLeftMs, tripHeading, whereAndWhen } from "@/lib/tripWords";
import { usePlaying } from "@/lib/usePlaying";
import { Picture } from "@/pictures/Picture";
import { useTheme } from "@/theme/theme";

type Props = {
  trip: TripView | null;
  music: DriveMusicStatus;
  onMusic: (status: DriveMusicStatus) => void;
  onChangeMusic: () => void;
  onProblem: (problem: string | null) => void;
  /** Only for trips followed by the phone's location; a drive ends in Maps. */
  onEndTrip?: () => void;
  /** Shown in the panel, above the buttons, and on the sheet. */
  messages: (on: "sheet" | "panel") => ReactNode;
  /** Maps hasn't started yet, but we still have the link to it. */
  onOpenMaps?: () => void;
};

export function Going({ trip, music, onMusic, onChangeMusic, onProblem, onEndTrip, messages, onOpenMaps }: Props) {
  const { baseUrl } = useSettings();
  const styles = useStyles();
  const playing = usePlaying(baseUrl);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState<"stop" | "ending" | null>(null);

  async function stop() {
    setBusy("stop");
    onProblem(null);
    const res = await drive.stopMusic(baseUrl);
    if (res.ok && res.body && typeof res.body === "object") {
      if (res.body.paused === false) onProblem("Spotify didn't pause. Pause it in Spotify itself.");
      onMusic(res.body);
    } else onProblem(`Couldn't stop: ${errorText(res)}`);
    setBusy(null);
  }

  async function pick(ending: DriveEnding, justThisTrip = false) {
    setBusy("ending");
    onProblem(null);
    const res = await drive.setEnding(baseUrl, ending, justThisTrip);
    if (res.ok && res.body && typeof res.body === "object") onMusic(res.body);
    else onProblem(`Couldn't change it: ${errorText(res)}`);
    setBusy(null);
  }

  /** Closes the sheet first, so it isn't still there on the way back. */
  const leaving = (go: () => void) => () => {
    setMore(false);
    go();
  };

  const arrived = trip?.state === "ARRIVED";
  const left = timeLeftMs(trip);
  const songs = useMemo(() => {
    // An older server doesn't send the lengths, so there's nothing to draw.
    if (arrived || !music.favouritesLeft) return [];
    // For a moment, the song on now can still be listed as the next one.
    const next = music.next && music.nextMs && music.next !== playing.item?.name ? { name: music.next, ms: music.nextMs } : null;
    return songStretches({ tripMs: left, nowMs: playing.leftMs, next, favourites: music.favouritesLeft });
    // Redrawn when the server is asked, not every time anything changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, music, playing.result]);

  const atStart = trip?.baseline?.remainingSeconds;
  const done = left !== null && atStart ? 1 - left / 1000 / atStart : 0;
  const stopsHere = arrived && music.ending === "arrive";
  const line = whereAndWhen(trip);
  const metres = trip?.latest?.remainingDistanceMeters;

  return (
    <>
      <PictureScreen
        heading={
          <View style={{ gap: 4 }}>
            <Heading size={arrived ? 60 : left === null ? 50 : 104}>{tripHeading(trip)}</Heading>
            {line && <WhereAndWhen parts={line} size={22} />}
            {trip?.state === "SUSPENDED" && <UnderHeading>Navigation is paused in Maps</UnderHeading>}
            {left !== null && trip?.mode !== "drive" && <UnderHeading size={14}>Times from Google Maps</UnderHeading>}
          </View>
        }
        picture={(space) => (
          <Picture
            {...space}
            scene={arrived ? "arrived" : "driving"}
            mode={trip?.mode}
            songs={songs}
            moving={playing.isPlaying}
            label={placeOf(trip) ?? ""}
            done={done}
          />
        )}
        describe={inWords(songs)}
        panel={
          <>
            <NowPlaying playing={playing} onMore={() => setMore(true)} />
            {stopsHere && <UnderPanel>The music stops when this song ends.</UnderPanel>}
            {messages("panel")}
            {onOpenMaps && <Button title="Open Maps" onPress={onOpenMaps} />}
            <View style={styles.buttons}>
              {!arrived && <Button title="Add a song" onPress={() => router.push("/add-song")} height={76} grow />}
              {stopsHere && (
                <Button title="Keep playing" onPress={() => pick("continue", true)} busy={busy === "ending"} height={76} grow />
              )}
              <Button
                title={arrived ? "Stop now" : "Stop music"}
                onPress={stop}
                busy={busy === "stop"}
                kind="second"
                height={76}
                grow
              />
            </View>
          </>
        }
      />

      <SlideUp visible={more} title="Your trip" onClose={() => setMore(false)}>
        {playing.item && (
          <Button
            title="Open in Spotify"
            kind="quiet"
            height={52}
            onPress={() => void Linking.openURL(spotifyWebUrl(playing.item!.uri))}
          />
        )}
        {left !== null && typeof metres === "number" && <Row label="Distance left" value={`${(metres / 1000).toFixed(1)} km`} />}
        <Row label="Up next" value={music.next ?? "Chosen near the end of this song"} />
        <Row label="Playlist" value={music.playlist} />
        <Row label="Songs queued" value={String(music.songsQueued ?? 0)} />
        {!!music.favourites && <Row label="Favourites to end on" value={String(music.favourites)} />}
        <Note>{music.note}</Note>
        {music.lastError && <Note>Last problem: {music.lastError}</Note>}
        <Line />
        <Title>When you arrive</Title>
        <ArrivalChoices value={music.ending} onPick={(ending) => void pick(ending)} disabled={busy !== null} />
        {messages("sheet")}
        <Line />
        <Button title="Choose different music" onPress={leaving(onChangeMusic)} kind="quiet" height={52} />
        {onEndTrip && <Button title="End trip" onPress={leaving(onEndTrip)} kind="quiet" height={52} />}
        <Button title="Settings" onPress={leaving(openSettings)} kind="quiet" height={52} />
      </SlideUp>
    </>
  );
}

/** The one line on a panel that isn't small print. */
function UnderPanel({ children }: { children: ReactNode }) {
  const { colors, fonts } = useTheme();
  return <Text style={{ color: colors.panelSoft, fontFamily: fonts.semi, fontSize: 18 }}>{children}</Text>;
}

/** What the picture shows, for screen readers. */
function inWords(songs: Stretch[]): string | undefined {
  const last = songs.filter((song) => song.kind === "favourite").at(-1);
  const words = songs.flatMap((song) => {
    if (song.kind === "next") return [`Next: ${song.name}`];
    if (song.kind === "choosing") return [`Still choosing ${minutes(song.ms)} of music`];
    return song === last ? [`Last song: ${song.name}`] : [];
  });
  return words.length ? words.join(". ") : undefined;
}
