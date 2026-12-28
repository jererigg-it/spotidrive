// Where Spotify sends people after they allow (or refuse) access:
// spotidrive-login://callback?code=…&state=…  (see +native-intent.ts).
// The code goes straight to the server, which finishes the login.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView } from "react-native";
import { Button, Note, Section, colors, styles } from "@/components/ui";
import { errorText, spotify } from "@/lib/api";
import { useSettings } from "@/lib/settings";

export default function SpotifyLoginScreen() {
  const { baseUrl, setSpotifyConnected } = useSettings();
  const { code, state, error } = useLocalSearchParams<{ code?: string; state?: string; error?: string }>();
  const [problem, setProblem] = useState<string | null>(null);
  const handled = useRef<string | null>(null); // each login can only be finished once

  useEffect(() => {
    if (!code || !state) {
      setProblem(
        error === "access_denied" ? "You didn't allow access, so nothing changed." : "Spotify didn't finish the login.",
      );
      return;
    }
    if (handled.current === state) return;
    handled.current = state;
    setProblem(null);
    void spotify.finishLogin(baseUrl, code, state).then((res) => {
      if (!res.ok) return setProblem(`Couldn't connect Spotify: ${errorText(res)}`);
      setSpotifyConnected(true);
      router.replace("/spotify");
    });
  }, [baseUrl, code, state, error]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scroll}>
      <Section title="Connecting Spotify">
        {problem ? <Note>{problem}</Note> : <ActivityIndicator color={colors.accent} />}
        {problem && <Button title="Back to Spotify tab" onPress={() => router.replace("/spotify")} />}
      </Section>
    </ScrollView>
  );
}
