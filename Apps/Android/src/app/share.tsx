// Opened when a place is shared from Google Maps or Waze.
// Asks how they're going, sends the shared text to the backend (which works out
// the destination and creates the trip), then reopens Maps with directions.
import { clearSharedPayloads, useIncomingShare } from "expo-sharing";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { Button, Note, Row, Section, colors, styles } from "@/components/ui";
import { ModePicker } from "@/components/ModePicker";
import type { CreateTripResponse, TravelMode } from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { launchNavigation } from "@/lib/maps";
import { useSettings } from "@/lib/settings";
import { startTrip } from "@/lib/startTrip";

type Phase = "waiting" | "creating" | "launching" | "done" | "error";

export default function ShareScreen() {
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
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Stack.Screen options={{ title: "Shared destination" }} />

      <Section title="Shared from Maps / Waze">
        <Text style={{ color: colors.text }} selectable>
          {text ?? `Nothing shared yet. In Google Maps, open a place → Share → ${APP_NAME}.`}
        </Text>
      </Section>

      <Section title="Trip">
        {incoming && (
          <>
            <Text style={{ color: colors.text }}>How are you going?</Text>
            <ModePicker
              value={null}
              onPick={start}
              disabled={phase === "creating" || phase === "launching"}
            />
          </>
        )}
        {(phase === "creating" || phase === "launching") && (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={{ color: colors.text }}>
              {phase === "creating" ? "Creating trip…" : "Opening Google Maps…"}
            </Text>
          </View>
        )}
        {where && <Row label="Destination" value={where} />}
        {message && <Note>{message}</Note>}
        {trip && phase !== "launching" && (
          <Button title="Open in Maps again" onPress={() => launch(trip)} secondary />
        )}
        {trip && <Button title="Choose music" onPress={() => router.replace("/spotify")} />}
        <Button title="Go to your trip" onPress={() => router.replace("/")} secondary />
      </Section>
    </ScrollView>
  );
}
