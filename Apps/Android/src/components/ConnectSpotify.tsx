// Shown on the trip screen until this user has connected Spotify. The login happens
// on Spotify's page and comes back through spotify-login.tsx.
import { useState } from "react";
import { Linking } from "react-native";
import { Button, Note, Section } from "@/components/ui";
import { errorText, spotify } from "@/lib/api";
import { useSettings } from "@/lib/settings";

export function ConnectSpotify() {
  const { baseUrl } = useSettings();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setProblem(null);
    const res = await spotify.startLogin(baseUrl);
    if (res.ok && res.body && typeof res.body === "object") await Linking.openURL(res.body.url);
    else setProblem(errorText(res));
    setBusy(false);
  }

  return (
    <Section title="First, connect Spotify">
      <Note>
        Your music plays in Spotify, and this app queues the songs for you. You need Spotify Premium.
      </Note>
      <Button title="Connect Spotify" onPress={connect} busy={busy} />
      {problem && <Note>Couldn&apos;t start: {problem}</Note>}
    </Section>
  );
}
