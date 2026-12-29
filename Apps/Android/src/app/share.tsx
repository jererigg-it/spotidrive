// Opened when a place is shared from Google Maps or Waze.
// Asks how they're going, sends the shared text to the backend (which works out
// the destination and creates the trip), then reopens Maps with directions.
import { clearSharedPayloads, useIncomingShare } from "expo-sharing";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SheetScreen } from "@/components/Layout";
import { ModeNotes, ModePicker } from "@/components/ModePicker";
import { Button, Note, Row, Title, useStyles } from "@/components/ui";
import type { CreateTripResponse, TravelMode } from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { launchNavigation } from "@/lib/maps";
import { useSettings } from "@/lib/settings";
import { startTrip } from "@/lib/startTrip";
import { useTheme } from "@/theme/theme";

type Phase = "waiting" | "creating" | "launching" | "done" | "error";

export default function ShareScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { baseUrl } = useSettings();
  const { sharedPayloads } = useIncomingShare();
  const incoming = sharedPayloads.find((p) => p.value?.trim())?.value.trim() ?? null;
  // The payload is cleared once its trip exists, so keep showing what it was.
  const [started, setStarted] = useState<string | null>(null);
  const text = incoming ?? started;

  const [phase, setPhase] = useState<Phase>("waiting");
  const [trip, setTrip] = useState<CreateTripResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function launch(t: CreateTripResponse) {
    setPhase("launching");
    try {
      await launchNavigation(t.launchUrl);
      setPhase("done");
      setMessage(`You're all set. ${APP_NAME} is following your trip.`);
    } catch (e) {
      setPhase("error");
      setMessage(`Couldn't open Maps: ${String(e)}`);
    }
  }

  async function start(mode: TravelMode) {
    if (!incoming) return;
    setPhase("creating");
    setMessage(null);
    setTrip(null); // a second share while this screen is open
    try {
      const created = await startTrip(baseUrl, { shared: incoming }, mode);
      setTrip(created);
      setStarted(incoming);
      clearSharedPayloads(); // so sharing the same place again later works
      await launch(created);
    } catch (e) {
      setPhase("error");
      setMessage(`Couldn't start a trip: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const where = trip?.destination?.destination ?? trip?.destination?.placeId;

  return (
    <SheetScreen title="Shared place" back>
      <Text style={styles.body} selectable>
        {text ?? `Nothing shared yet. In Google Maps, open a place → Share → ${APP_NAME}.`}
      </Text>
      {incoming && (
        <>
          <Title>How are you going?</Title>
          <ModePicker value={null} onPick={start} disabled={phase === "creating" || phase === "launching"} />
          <ModeNotes mode={null} on="sheet" />
        </>
      )}
      {(phase === "creating" || phase === "launching") && (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <ActivityIndicator color={colors.chosen} />
          <Text style={styles.body}>{phase === "creating" ? "Creating trip…" : "Opening Google Maps…"}</Text>
        </View>
      )}
      {where && <Row label="Destination" value={where} />}
      {message && <Note>{message}</Note>}
      {trip && <Button title="Next: choose your music" onPress={() => router.dismissTo("/")} />}
      {trip && phase !== "launching" && (
        <Button title="Open in Maps again" onPress={() => launch(trip)} kind="quiet" height={52} />
      )}
    </SheetScreen>
  );
}
