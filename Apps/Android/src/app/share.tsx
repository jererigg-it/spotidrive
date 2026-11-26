// "Share to SpotiDrive": opened when a place is shared from Google Maps or Waze.
// Sends the shared text to the backend (which works out the destination and
// creates a Navigation Connect trip), then reopens Maps already navigating
// with the trip token.
import { clearSharedPayloads, useIncomingShare } from "expo-sharing";
import { router, Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { Button, Note, ResponseView, Row, Section, colors, styles } from "@/components/ui";
import { google, redactToken, type ApiResult, type CreateTripResponse } from "@/lib/api";
import { launchNavigation } from "@/lib/maps";
import { useSettings } from "@/lib/settings";

type Phase = "waiting" | "creating" | "launching" | "done" | "error";

export default function ShareScreen() {
  const { baseUrl } = useSettings();
  const { sharedPayloads } = useIncomingShare();
  const text = sharedPayloads.find((p) => p.value?.trim())?.value.trim() ?? null;

  const [phase, setPhase] = useState<Phase>("waiting");
  const [result, setResult] = useState<ApiResult | null>(null);
  const [trip, setTrip] = useState<CreateTripResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // The same share must only ever create one trip.
  const handled = useRef<string | null>(null);

  async function launch(t: CreateTripResponse) {
    setPhase("launching");
    try {
      await launchNavigation(t.launchUrl);
      setPhase("done");
      setMessage("Back from Maps. The backend keeps recording the ETA.");
    } catch (e) {
      setPhase("error");
      setMessage(`Couldn't open Maps: ${String(e)}`);
    }
  }

  useEffect(() => {
    // Cleared after a successful trip, so sharing the same place again later works.
    if (!text) {
      handled.current = null;
      return;
    }
    if (handled.current === text) return;
    handled.current = text;
    (async () => {
      setPhase("creating");
      setMessage(null);
      const res = await google.createTripFromShare(baseUrl, text);
      if (res.ok && res.body && typeof res.body === "object") {
        const body = res.body as CreateTripResponse;
        setTrip(body);
        setResult({ ...res, body: { ...body, launchUrl: redactToken(body.launchUrl) } });
        clearSharedPayloads();
        await launch(body);
      } else {
        setResult(res);
        setPhase("error");
        setMessage(
          res.status === 0
            ? "Can't reach the backend. Is it running, and is the URL right in Settings?"
            : "The backend couldn't start a trip from this share.",
        );
      }
    })();
  }, [text, baseUrl]);

  const where = trip?.destination?.destination ?? trip?.destination?.placeId;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Stack.Screen options={{ title: "Shared destination" }} />

      <Section title="Shared from Maps / Waze">
        <Text style={{ color: colors.text }} selectable>
          {text ?? "Nothing shared yet. In Google Maps, open a place → Share → SpotiDrive."}
        </Text>
      </Section>

      <Section title="Trip">
        {(phase === "creating" || phase === "launching") && (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={{ color: colors.text }}>
              {phase === "creating" ? "Creating trip…" : "Opening Google Maps…"}
            </Text>
          </View>
        )}
        {where && <Row label="Destination" value={where} />}
        {trip?.resolvedFrom && <Row label="Found via" value={trip.resolvedFrom} />}
        {message && <Note>{message}</Note>}
        {trip && phase !== "launching" && (
          <Button title="Open in Maps again" onPress={() => launch(trip)} secondary />
        )}
        <Button title="Go to Drive tab" onPress={() => router.replace("/")} secondary />
        <ResponseView label="POST /google/api/trip" result={result} />
      </Section>
    </ScrollView>
  );
}
