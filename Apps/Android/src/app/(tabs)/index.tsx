// Drive tab: exercises the Google Navigation Connect backend.
// destination → POST /google/api/trip → open Maps → poll trip + budget.
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import {
  Button,
  Field,
  Note,
  ResponseView,
  Row,
  Section,
  colors,
  styles,
} from "@/components/ui";
import {
  formatSeconds,
  google,
  redactToken,
  type ApiResult,
  type Budget,
  type CreateTripResponse,
  type TripView,
} from "@/lib/api";
import { launchNavigation } from "@/lib/maps";
import { useSettings } from "@/lib/settings";

const POLL_MS = 15_000; // Google updates roughly every 60 s; 15 s is plenty.

export default function DriveScreen() {
  const { baseUrl } = useSettings();
  const [destination, setDestination] = useState("");
  const [created, setCreated] = useState<CreateTripResponse | null>(null);
  const [createResult, setCreateResult] = useState<ApiResult | null>(null);
  const [launchResult, setLaunchResult] = useState<string | null>(null);
  const [tripResult, setTripResult] = useState<ApiResult<TripView> | null>(null);
  const [budgetResult, setBudgetResult] = useState<ApiResult<Budget> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);

  // "latest" until we've created a trip in this session.
  const tripId = created?.tripId ?? "latest";

  async function createTrip() {
    setBusy("create");
    setLaunchResult(null);
    const res = await google.createTrip(baseUrl, destination.trim());
    // Never show the bearer token on screen.
    if (res.ok && res.body && typeof res.body === "object") {
      const body = res.body as CreateTripResponse;
      setCreated(body);
      setCreateResult({ ...res, body: { ...body, launchUrl: redactToken(body.launchUrl) } });
    } else {
      setCreateResult(res);
    }
    setBusy(null);
  }

  async function openMaps() {
    if (!created) return;
    setBusy("launch");
    try {
      const r = await launchNavigation(created.launchUrl);
      setLaunchResult(`Returned from Maps (resultCode ${r.resultCode})`);
    } catch (e) {
      setLaunchResult(`Launch failed: ${String(e)}`);
    }
    setBusy(null);
  }

  const refresh = useCallback(async () => {
    const [trip, budget] = await Promise.all([
      google.getTrip(baseUrl, tripId),
      google.getBudget(baseUrl, tripId),
    ]);
    setTripResult(trip);
    setBudgetResult(budget);
  }, [baseUrl, tripId]);

  async function refreshNow() {
    setBusy("refresh");
    await refresh();
    setBusy(null);
  }

  // Background polling while the switch is on.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    if (!polling) return;
    refreshRef.current();
    const t = setInterval(() => refreshRef.current(), POLL_MS);
    return () => clearInterval(t);
  }, [polling]);

  const trip = tripResult?.ok ? (tripResult.body as TripView) : null;
  const budget =
    budgetResult && (budgetResult.status === 200 || budgetResult.status === 202)
      ? (budgetResult.body as Budget)
      : null;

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
        <ResponseView label="POST /google/api/trip" result={createResult} />
      </Section>

      <Section title="2 · Open Google Maps">
        <Note>
          Sends the launch URL with EXTRA_REFERRER_NAME set to this app&apos;s package. Accept the
          trip-sharing consent in Maps, then come back here.
        </Note>
        <Button
          title="Start navigation in Maps"
          onPress={openMaps}
          busy={busy === "launch"}
          disabled={!created}
        />
        {launchResult && <Note>{launchResult}</Note>}
      </Section>

      <Section title={`3 · Trip status (${created ? "this trip" : "latest"})`}>
        <View style={[styles.row, { alignItems: "center" }]}>
          <Text style={styles.rowLabel}>Auto-refresh every {POLL_MS / 1000}s</Text>
          <Switch
            value={polling}
            onValueChange={setPolling}
            trackColor={{ true: colors.accent }}
          />
        </View>
        <Button title="Refresh now" onPress={refreshNow} busy={busy === "refresh"} secondary />

        {trip && (
          <View style={{ gap: 6 }}>
            <Row label="State" value={trip.state} />
            <Row label="Baseline" value={formatSeconds(trip.baseline?.remainingSeconds)} />
            <Row label="Latest reported" value={formatSeconds(trip.latest?.remainingSeconds)} />
            <Row label="Snapshots" value={String(trip.history.length)} />
          </View>
        )}
        {budget && (
          <View style={{ gap: 6 }}>
            <Row label="Budget now" value={formatSeconds(budget.remainingSeconds)} />
            <Row
              label="ETA"
              value={budget.etaAt ? new Date(budget.etaAt).toLocaleTimeString() : "–"}
            />
          </View>
        )}

        <ResponseView label={`GET trip/${shortId(tripId)}`} result={tripResult} />
        <ResponseView label={`GET trip/${shortId(tripId)}/budget`} result={budgetResult} />
      </Section>
    </ScrollView>
  );
}

function shortId(id: string) {
  return id === "latest" ? id : id.slice(0, 8) + "…";
}
