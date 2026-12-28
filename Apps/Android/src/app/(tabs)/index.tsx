// Drive tab: exercises the Google Navigation Connect backend.
// destination → POST /google/api/trip → open Maps → poll trip + budget.
import { useState } from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import {
  Button,
  Field,
  Note,
  Section,
  colors,
  styles,
} from "@/components/ui";
import { DriveMusic } from "@/components/DriveMusic";
import { TripStatus } from "@/components/TripStatus";
import {
  errorText,
  google,
  type ApiResult,
  type CreateTripResponse,
  type TripView,
} from "@/lib/api";
import { launchNavigation } from "@/lib/maps";
import { useSettings } from "@/lib/settings";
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
  const [created, setCreated] = useState<CreateTripResponse | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [tripResult, setTripResult] = useState<ApiResult<TripView> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);

  // Always follow the newest trip, however it was made (button or share). The
  // phone keeps no trip state of its own, so a restart mid-drive loses nothing.
  // Auto-refresh is on while that trip is live, and only while this tab shows.
  async function refresh() {
    const res = await google.getTrip(baseUrl);
    setTripResult(res);
    if (res.ok && res.body && typeof res.body === "object") setPolling(isLive(res.body));
  }
  usePolling(refresh, polling ? POLL_MS : null);

  async function createTrip() {
    setBusy("create");
    setCreateError(null);
    setLaunchError(null);
    const res = await google.createTrip(baseUrl, destination.trim());
    // The reply holds the trip's secret token (in launchUrl): never show it raw.
    if (res.ok && res.body && typeof res.body === "object") {
      const body = res.body as CreateTripResponse;
      setCreated(body);
      setTripResult(null); // this belonged to the previous trip
      void refresh();
    } else {
      setCreateError(errorText(res));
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

  async function refreshNow() {
    setBusy("refresh");
    await refresh();
    setBusy(null);
  }

  const trip = tripResult?.ok ? (tripResult.body as TripView) : null;
  // A newer trip (e.g. a shared place) replaced the one made with the button,
  // so its Maps link must not be launched any more.
  const superseded = !!created && !!trip && trip.tripId !== created.tripId;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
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
            {created.destination?.destination ? `: ${created.destination.destination}` : ""}. Start
            navigation below.
          </Note>
        )}
      </Section>

      <Section title="2 · Open Google Maps">
        <Note>
          If Maps asks to share your trip progress with SpotiDrive, accept. That&apos;s how it knows
          how long you have left.
        </Note>
        <Button
          title="Start navigation in Maps"
          onPress={openMaps}
          busy={busy === "launch"}
          disabled={!created || superseded}
        />
        {superseded && <Note>A newer trip has replaced this one. Create a trip to go again.</Note>}
        {launchError && <Note>Couldn&apos;t open Maps: {launchError}</Note>}
      </Section>

      <Section title="3 · Your trip">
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

      <DriveMusic />
    </ScrollView>
  );
}
