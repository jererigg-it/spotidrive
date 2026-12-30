// The trip screen, which is the whole app: one step at a time. Where to, then Maps, then the music, then the
// trip itself. lib/tripStep.ts decides which one shows.
// Maps comes before music because it's what tells us how long a drive has left:
// until it's navigating, there's no time to fit the songs to.
import { useEffect, useRef, useState } from "react";
import { Keyboard, TextInput, View } from "react-native";
import { ConnectSpotify } from "@/components/ConnectSpotify";
import { Going } from "@/components/Going";
import { PictureScreen, SheetScreen, openSettings } from "@/components/Layout";
import { ModeNotes, ModePicker } from "@/components/ModePicker";
import { Playlists } from "@/components/Playlists";
import { Button, Heading, Note, SquareButton, UnderHeading, useStyles } from "@/components/ui";
import {
  drive,
  errorText,
  google,
  type CreateTripResponse,
  type DriveMusicStatus,
  type TravelMode,
  type TripView,
} from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { launchNavigation } from "@/lib/maps";
import { useSettings, useSpotifyCheck } from "@/lib/settings";
import { startTrip } from "@/lib/startTrip";
import { follow, mayUseLocation, stopFollowing } from "@/lib/tripLocation";
import { isLive, tripStep } from "@/lib/tripStep";
import { placeOf } from "@/lib/tripWords";
import { usePolling } from "@/lib/usePolling";
import { Picture } from "@/pictures/Picture";
import { useTheme } from "@/theme/theme";

const POLL_MS = 15_000; // Google updates roughly every 60 s; 15 s is plenty.

export default function TripScreen() {
  const styles = useStyles();
  const { baseUrl, spotifyConnected } = useSettings();
  const { colors, fonts, radius } = useTheme();
  const [trip, setTrip] = useState<TripView | null>(null);
  const [music, setMusic] = useState<DriveMusicStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  /** A step they asked for instead of the usual one. */
  const [detour, setDetour] = useState<"where" | "music" | null>(null);

  const [destination, setDestination] = useState("");
  const [mode, setMode] = useState<TravelMode>("drive");
  const [created, setCreated] = useState<CreateTripResponse | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notSharing, setNotSharing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  /** Ended here, though the server may not have heard yet. */
  const ended = useRef<string | null>(null);
  useSpotifyCheck();

  // Always follow the newest trip, however it was made (typed or shared). The
  // phone keeps no trip state of its own, so a restart mid-drive loses nothing.
  async function refresh() {
    const [t, m] = await Promise.all([google.getTrip(baseUrl), drive.musicStatus(baseUrl)]);
    const failed = [t, m].find((r) => !r.ok && r.status !== 404);
    // After a failed check, keep showing what we last knew.
    setOffline(failed ? errorText(failed) : null);
    if (m.ok && m.body && typeof m.body === "object") setMusic(m.body);
    if (t.status === 404) setTrip(null);
    if (t.ok || t.status === 404) setLoaded(true);
    if (t.ok && t.body && typeof t.body === "object") {
      setTrip(t.body);
      await keepFollowing(t.body);
    }
  }
  const musicOn = music?.active ?? false;
  usePolling(refresh, musicOn || (trip && isLive(trip)) ? POLL_MS : null);

  /** Walking, cycling and transit trips are followed by this phone's location. */
  async function keepFollowing(t: TripView) {
    if (t.mode === "drive") return setNotSharing(false);
    const live = isLive(t);
    if (live && ended.current === t.tripId) {
      // Never share the location again for a trip they've ended: tell the server instead.
      await google.endTrip(baseUrl, t.tripId);
      return;
    }
    // Picks a trip up again if Android closed the app part-way through.
    if (!live) await stopFollowing(t.tripId);
    const sharing = !live || ((await mayUseLocation()) && (await follow(t.tripId).then(() => true, () => false)));
    setNotSharing(!sharing);
  }

  // A new trip, typed or shared, always starts from its own first step.
  const tripId = trip?.tripId;
  useEffect(() => setDetour(null), [tripId]);

  async function openMaps(link: CreateTripResponse) {
    try {
      await launchNavigation(link.launchUrl);
    } catch (e) {
      setProblem(`Couldn't open Maps: ${String(e)}`);
    }
  }

  async function start() {
    Keyboard.dismiss();
    setBusy("start");
    setProblem(null);
    try {
      // The reply holds the trip's secret token (in launchUrl): never show it raw.
      const link = await startTrip(baseUrl, { destination: destination.trim() }, mode);
      setCreated(link);
      setDestination("");
      await refresh(); // so the next step is ready when they come back
      await openMaps(link);
    } catch (e) {
      setProblem(`Couldn't start the trip: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(null);
  }

  async function endTrip(id: string) {
    setBusy("end");
    setProblem(null);
    ended.current = id;
    await stopFollowing(id); // even if the server can't be reached
    const res = await google.endTrip(baseUrl, id);
    if (res.ok) await refresh();
    else setProblem(`Couldn't end the trip on the server: ${errorText(res)}`);
    setBusy(null);
  }

  const step = detour ?? tripStep(trip, musicOn);
  // Only this trip's own link: a shared place may have replaced the typed one.
  const link = created && created.tripId === tripId ? created : null;
  const followed = !!trip && trip.mode !== "drive" && isLive(trip);
  const needsSpotify = spotifyConnected === false && (step === "where" || step === "music");

  /** Anything that needs saying, whichever step is showing. */
  const messages = (on: "sheet" | "panel") => (
    <>
      {offline && <Note on={on}>Not up to date: {offline}</Note>}
      {notSharing && step !== "where" && (
        <Note on={on}>
          {APP_NAME} can&apos;t see your location, so the time left won&apos;t keep up. Allow it in
          Android&apos;s settings, then come back here.
        </Note>
      )}
      {problem && <Note on={on}>{problem}</Note>}
    </>
  );

  if (!loaded) {
    return (
      <SheetScreen title={APP_NAME} settings>
        <Note>{offline ?? "Checking your trip…"}</Note>
        {offline && (
          <Button
            title="Try again"
            onPress={async () => {
              setBusy("retry");
              await refresh();
              setBusy(null);
            }}
            busy={busy === "retry"}
          />
        )}
      </SheetScreen>
    );
  }

  if (needsSpotify) return <ConnectSpotify offline={offline} />;

  if (step === "where") {
    return (
      <PictureScreen
        key="where"
        heading={
          <View style={{ gap: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={{ flex: 1 }}>
                <Heading size={60}>Where to?</Heading>
              </View>
              <SquareButton icon="settings" label="Settings" onPress={openSettings} />
            </View>
            <TextInput
              accessibilityLabel="Place or address"
              value={destination}
              onChangeText={setDestination}
              placeholder="Place or address"
              placeholderTextColor={colors.off}
              cursorColor={colors.placeText}
              selectionColor={colors.off}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => destination.trim() && start()}
              style={{
                minHeight: 72,
                paddingHorizontal: 22,
                borderRadius: radius.button,
                backgroundColor: colors.place,
                color: colors.placeText,
                fontFamily: fonts.semi,
                fontSize: 24,
              }}
            />
            <ModePicker value={mode} onPick={setMode} disabled={busy === "start"} />
          </View>
        }
        picture={(space) => <Picture {...space} scene="setting off" mode={mode} label={destination.trim()} />}
        panel={
          <>
            {messages("panel")}
            {detour === null && trip?.state === "CLIENT_ERROR" && (
              <Note on="panel">Maps couldn&apos;t follow your last trip. Try starting it again.</Note>
            )}
            <Button title="Start in Maps" onPress={start} busy={busy === "start"} disabled={!destination.trim()} height={72} />
            {detour === "where" && <Button title="Back to your trip" onPress={() => setDetour(null)} kind="second" height={56} />}
            {mode === "drive" ? (
              <Note on="panel">
                Let Maps share your trip when it asks. You can also share a place here straight from Google Maps.
              </Note>
            ) : (
              <ModeNotes mode={mode} on="panel" />
            )}
            {detour === null && music?.result && <Note on="panel">Last trip: {music.result}.</Note>}
          </>
        }
      />
    );
  }

  if (step === "maps" && trip) {
    const place = placeOf(trip);
    return (
      <PictureScreen
        key="maps"
        heading={
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={{ flex: 1 }}>
                <Heading size={50}>Over to Maps</Heading>
              </View>
              <SquareButton icon="settings" label="Settings" onPress={openSettings} />
            </View>
            <UnderHeading size={18}>Start navigation there, then come back.</UnderHeading>
          </View>
        }
        picture={(space) => <Picture {...space} scene="setting off" label={place ?? ""} />}
        panel={
          <>
            {messages("panel")}
            {place && <Note on="panel">Going to {place}</Note>}
            <Note on="panel">Your time can take a minute to arrive. If Maps was already navigating, end that first.</Note>
            {link ? (
              <Button title="Open Maps" onPress={() => openMaps(link)} height={72} />
            ) : (
              // The link isn't kept, so it's gone if Android closed the app meanwhile.
              <Note on="panel">Didn&apos;t start in Maps? Tap &quot;Change place&quot; and enter the place again.</Note>
            )}
            <View style={styles.buttons}>
              <Button title="Choose music" onPress={() => setDetour("music")} kind="second" height={56} grow />
              <Button title="Change place" onPress={() => setDetour("where")} kind="second" height={56} grow />
            </View>
          </>
        }
      />
    );
  }

  if (step === "going" && music) {
    return (
      <Going
        key="going"
        trip={trip}
        music={music}
        onMusic={setMusic}
        onChangeMusic={() => setDetour("music")}
        onProblem={setProblem}
        onEndTrip={followed ? () => void endTrip(trip.tripId) : undefined}
        messages={messages}
        onOpenMaps={trip?.state === "NEW" && link ? () => void openMaps(link) : undefined}
      />
    );
  }

  return (
    <Playlists
      key={baseUrl}
      trip={trip}
      onPicked={() => setDetour(null)}
      messages={
        <>
          {messages("sheet")}
          {!musicOn && music?.lastError && <Note>Last time: {music.note}.</Note>}
        </>
      }
    >
      {followed && (
        <Button title="End trip" onPress={() => endTrip(trip.tripId)} busy={busy === "end"} kind="quiet" height={52} />
      )}
      {detour === "music" ? (
        <Button title="Back to your trip" onPress={() => setDetour(null)} kind="quiet" height={52} />
      ) : (
        <Button title="Change place" onPress={() => setDetour("where")} kind="quiet" height={52} />
      )}
    </Playlists>
  );
}
