// Settings tab: which backend to talk to, and a quick reachability check.
import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, Field, Note, ResponseView, Row, Section, styles } from "@/components/ui";
import { google, type ApiResult } from "@/lib/api";
import { ANDROID_PACKAGE, builtPackage } from "@/lib/maps";
import { useSettings } from "@/lib/settings";

export default function SettingsScreen() {
  const { baseUrl, setBaseUrl } = useSettings();
  const [draft, setDraft] = useState(baseUrl);
  const [ping, setPing] = useState<ApiResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function check() {
    const url = draft.trim();
    setBaseUrl(url);
    setBusy(true);
    // Any HTTP answer (even 404 "No trips yet") proves the server is reachable.
    setPing(await google.getTrip(url, "latest"));
    setBusy(false);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Section title="Backend">
        <Field
          label="Base URL (PC's LAN IP, port of next dev)"
          value={draft}
          onChangeText={setDraft}
          keyboardType="url"
          placeholder="http://192.168.1.100:3000"
        />
        <Button title="Save & test connection" onPress={check} busy={busy} />
        <Note>
          Start the backend with `npx next dev -H 0.0.0.0` in Apps/Web. A status of 0 means the
          phone can&apos;t reach the PC (wrong IP, different Wi-Fi, or Windows Firewall).
        </Note>
        <ResponseView label="GET /google/api/trip/latest" result={ping} />
      </Section>

      <Section title="Build">
        <Row label="Expected package" value={ANDROID_PACKAGE} />
        <Row label="This build" value={builtPackage() ?? "unknown"} />
        <Row label="Default URL" value={process.env.EXPO_PUBLIC_API_URL ?? "(not set)"} />
      </Section>
    </ScrollView>
  );
}
