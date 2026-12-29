// Trip tab, in the order you'd do it: destination, Maps, music, then follow the trip.
// Maps comes before music because it's what tells us how long a drive has left:
// until it's navigating, there's no time to fit the songs to.
import { useRef, useState } from "react";
import { Keyboard, ScrollView, Switch, Text, View } from "react-native";
import {
  Button,
  Field,
  Note,
  Section,
  colors,
  styles,
} from "@/components/ui";
import { ModePicker } from "@/components/ModePicker";
import { MusicStep } from "@/components/MusicStep";
import { TripStatus } from "@/components/TripStatus";
import {
  errorText,
  google,
  type ApiResult,
  type CreateTripResponse,
  type TravelMode,
  type TripView,
} from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { launchNavigation } from "@/lib/maps";
import { useSettings } from "@/lib/settings";
import { startTrip } from "@/lib/startTrip";
import { follow, mayUseLocation, stopFollowing } from "@/lib/tripLocation";
import { usePolling } from "@/lib/usePolling";

const POLL_MS = 15_000; // Google updates roughly every 60 s; 15 s is plenty.

// A trip is still worth following while Google can still report on it:
// not finished, and younger than the 12 h a Navigation Connect trip lives.
const LIVE_STATES = new Set(["NEW", "ENROUTE", "SUSPENDED"]);
const TRIP_LIFETIME_MS = 12 * 60 * 60 * 1000;

function isLive(trip: TripView) {
  const age = Date.now() - Date.parse(trip.createdAt);
  return LIVE_STATES.has(trip.state) && age < TRIP_LIFETIME_MS;
}

export default function DriveScreen() {
  const { baseUrl } = useSettings();
  const [destination, setDestination] = useState("");
  const [mode, setMode] = useState<TravelMode>("drive");
  const [notSharing, setNotSharing] = useState(false);
  const [created, setCreated] = useState<CreateTripResponse | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [tripResult, setTripResult] = useState<ApiResult<TripView> | null>(null);
  const [endError, setEndError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);
  /** Ended here, though the server may not have heard yet. */
  const ended = useRef<string | null>(null);

  // Always follow the newest trip, however it was made (button or share). The
  // phone keeps no trip state of its own, so a restart mid-drive loses nothing.
  // Auto-refresh is on while that trip is live, and only while this tab shows.
  async function refresh() {
    const res = await google.getTrip(baseUrl);
    setTripResult(res);
    if (!res.ok || !res.body || typeof res.body !== "object") return;
    const trip = res.body;
    const live = isLive(trip);
    setPolling(live);
    if (trip.mode === "drive") return setNotSharing(false);
    if (live && ended.current === trip.tripId) {
      // Never share the location again for a trip they've ended: tell the server instead.
      await google.endTrip(baseUrl, trip.tripId);
      return;
    }
    // Picks a trip up again if Android closed the app part-way through.
    if (!live) await stopFollowing(trip.tripId);
    const sharing = !live || ((await mayUseLocation()) && (await follow(trip.tripId).then(() => true, () => false)));
    setNotSharing(!sharing);
  }
  usePolling(refresh, polling ? POLL_MS : null);

  async function createTrip() {
    Keyboard.dismiss(); // it would cover the button that opens Maps
    setBusy("create");
    setCreateError(null);
    setLaunchError(null);
    try {
      // The reply holds the trip's secret token (in launchUrl): never show it raw.
      setCreated(await startTrip(baseUrl, { destination: destination.trim() }, mode));
      setTripResult(null); // this belonged to the previous trip
      void refresh();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  }

  async function openMaps() {
    if (!created) return;
    setBusy("launch");
    setLaunchError(null);
    try {
      await launchNavigation(created.launchUrl);
    } catch (e) {
      setLaunchError(String(e));
    }
    setBusy(null);
  }

  async function endTrip(tripId: string) {
    setBusy("end");
    setEndError(null);
    ended.current = tripId;
    await stopFollowing(tripId); // even if the server can't be reached
    const res = await google.endTrip(baseUrl, tripId);
    if (res.ok) {
      setCreated(null);
      await refresh();
    } else {
      setEndError(errorText(res));
    }
    setBusy(null);
  }

  async function refreshNow() {
    setBusy("refresh");
    await refresh();
    setBusy(null);
  }

  const trip = tripResult?.ok ? (tripResult.body as TripView) : null;
  // A newer trip (e.g. a shared place) replaced the one made with the button,
  // so its Maps link must not be launched any more.
  const superseded = !!created && !!trip && trip.tripId !== created.tripId;
  // Under way and followed by location, so it's ours to end.
  const followed = !!trip && trip.mode !== "drive" && isLive(trip);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scroll}
      // Without this, the first tap after typing only closes the keyboard.
      keyboardShouldPersistTaps="handled"
    >
      <Section title="1 · Create trip">
        <Field
          label="Destination (address or lat,lng)"
          value={destination}
          onChangeText={setDestination}
          placeholder="e.g. Calgary Tower, Calgary"
          autoCapitalize="words"
          returnKeyType="go"
          onSubmitEditing={createTrip}
        />
        <ModePicker value={mode} onPick={setMode} disabled={busy === "create"} />
        <Button
          title="Create trip"
          onPress={createTrip}
          busy={busy === "create"}
          disabled={!destination.trim()}
        />
        {createError && <Note>Couldn&apos;t create the trip: {createError}</Note>}
        {created && !superseded && (
          <Note>
            ✓ Trip ready
            {created.destination?.destination ? `: ${created.destination.destination}` : ""}. Next,
            start navigation in Maps, then come back to choose your music.
          </Note>
        )}
      </Section>

      <Section title="2 · Open Google Maps">
        {!followed && (
          <Note>
            If Maps asks to share your trip progress, accept. That&apos;s how {APP_NAME} knows how
            long you have left.
          </Note>
        )}
        <Button
          title="Start navigation in Maps"
          onPress={openMaps}
          busy={busy === "launch"}
          disabled={!created || superseded}
        />
        {superseded && <Note>A newer trip has replaced this one. Create a trip to go again.</Note>}
        {launchError && <Note>Couldn&apos;t open Maps: {launchError}</Note>}
      </Section>

      <MusicStep />

      <Section title="4 · Your trip">
        {notSharing && (
          <Note>
            {APP_NAME} can&apos;t see your location, so the time left won&apos;t keep up. Allow it in
            Android&apos;s settings, then come back here.
          </Note>
        )}
        {followed && (
          <Button title="End trip" onPress={() => endTrip(trip.tripId)} busy={busy === "end"} secondary />
        )}
        {endError && <Note>Couldn&apos;t end the trip on the server: {endError}</Note>}
        <TripStatus tripResult={tripResult} live={!!trip && isLive(trip)}>
          <View style={[styles.row, { alignItems: "center" }]}>
            <Text style={styles.rowLabel}>Auto-refresh every {POLL_MS / 1000}s</Text>
            <Switch
              value={polling}
              onValueChange={setPolling}
              trackColor={{ true: colors.accent }}
            />
          </View>
          <Button title="Refresh now" onPress={refreshNow} busy={busy === "refresh"} secondary />
        </TripStatus>
      </Section>
    </ScrollView>
  );
}
