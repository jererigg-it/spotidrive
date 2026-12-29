// The trip screen, which is the whole app: one step at a time. Where to, then Maps, then the music, then the
// trip itself. lib/tripStep.ts decides which one shows.
// Maps comes before music because it's what tells us how long a drive has left:
// until it's navigating, there's no time to fit the songs to.
import { useEffect, useRef, useState } from "react";
import { Keyboard, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectSpotify } from "@/components/ConnectSpotify";
import { Going } from "@/components/Going";
import { ModePicker } from "@/components/ModePicker";
import { Playlists } from "@/components/Playlists";
import { TripStatus } from "@/components/TripStatus";
import { Button, Field, Note, Section, StepLabel, styles } from "@/components/ui";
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
import { usePolling } from "@/lib/usePolling";

const POLL_MS = 15_000; // Google updates roughly every 60 s; 15 s is plenty.

export default function TripScreen() {
  const { baseUrl, spotifyConnected } = useSettings();
  const insets = useSafeAreaInsets();
  const padding = [styles.scroll, { paddingBottom: 24 + insets.bottom }];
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

  if (!loaded) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={padding}>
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
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={padding}
      // Without this, the first tap after typing only closes the keyboard.
      keyboardShouldPersistTaps="handled"
    >
      {offline && <Note>Not up to date: {offline}</Note>}
      {needsSpotify && <ConnectSpotify />}

      {step === "where" && !needsSpotify && (
        <>
          <StepLabel>Step 1 of 3</StepLabel>
          <Text style={styles.heading}>Where are you going?</Text>
          <Section>
            <Field
              label="Place or address"
              value={destination}
              onChangeText={setDestination}
              placeholder="e.g. Calgary Tower, Calgary"
              autoCapitalize="words"
              returnKeyType="go"
              onSubmitEditing={() => destination.trim() && start()}
            />
            <ModePicker value={mode} onPick={setMode} disabled={busy === "start"} />
            <Button
              title="Start in Maps"
              onPress={start}
              busy={busy === "start"}
              disabled={!destination.trim()}
            />
            {mode === "drive" && (
              <Note>
                If Maps asks to share your trip progress, accept. That&apos;s how {APP_NAME} knows how long
                you have left.
              </Note>
            )}
          </Section>
          <Note>Or, in Google Maps: open a place, tap Share and choose {APP_NAME}.</Note>
          {detour === null && trip?.state === "CLIENT_ERROR" && (
            <Note>Maps couldn&apos;t follow your last trip. Try starting it again.</Note>
          )}
          {detour === null && music?.result && <Note>Last trip: {music.result}.</Note>}
          {detour === "where" && <Button title="Back to your trip" onPress={() => setDetour(null)} secondary />}
        </>
      )}

      {step === "maps" && trip && (
        <>
          <StepLabel>Step 1 of 3</StepLabel>
          <Text style={styles.heading}>Start navigation in Maps</Text>
          <Section>
            <TripStatus trip={trip} />
            <Note>
              Come back here once Maps is giving directions. It can take a minute for the time to arrive. If
              Maps was already navigating somewhere, end that first.
            </Note>
            {link ? (
              <Button title="Open Maps" onPress={() => openMaps(link)} />
            ) : (
              // The link isn't kept, so it's gone if Android closed the app meanwhile.
              <Note>Didn&apos;t start in Maps? Tap &quot;Go somewhere else&quot; and enter the place again.</Note>
            )}
            <Button title="Choose music now" onPress={() => setDetour("music")} secondary />
          </Section>
        </>
      )}

      {step === "music" && !needsSpotify && (
        <>
          <StepLabel>Step 2 of 3</StepLabel>
          <Playlists key={baseUrl} onPicked={() => setDetour(null)} />
          {!musicOn && music?.lastError && <Note>Last time: {music.note}.</Note>}
          {detour === "music" && <Button title="Back to your trip" onPress={() => setDetour(null)} secondary />}
        </>
      )}

      {step === "going" && music && (
        <>
          {trip && (
            <Section>
              <TripStatus trip={trip} />
              {trip.state === "NEW" && link && <Button title="Open Maps" onPress={() => openMaps(link)} />}
            </Section>
          )}
          <Going music={music} onMusic={setMusic} onChangeMusic={() => setDetour("music")} />
        </>
      )}

      {notSharing && step !== "where" && (
        <Note>
          {APP_NAME} can&apos;t see your location, so the time left won&apos;t keep up. Allow it in
          Android&apos;s settings, then come back here.
        </Note>
      )}
      {problem && <Note>{problem}</Note>}
      {followed && (
        <Button title="End trip" onPress={() => endTrip(trip.tripId)} busy={busy === "end"} secondary />
      )}
      {detour === null && (step === "maps" || step === "music") && (
        <Button title="Go somewhere else" onPress={() => setDetour("where")} secondary />
      )}
    </ScrollView>
  );
}
