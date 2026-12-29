// Where Spotify sends people after they allow (or refuse) access:
// spotidrive-login://callback?code=…&state=…  (see +native-intent.ts).
// The code goes straight to the server, which finishes the login.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";
import { SheetScreen } from "@/components/Layout";
import { Button, Note } from "@/components/ui";
import { errorText, spotify } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { useTheme } from "@/theme/theme";

export default function SpotifyLoginScreen() {
  const { colors } = useTheme();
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
      router.dismissTo("/");
    });
  }, [baseUrl, code, state, error]);

  return (
    <SheetScreen title="Connecting Spotify">
      {problem ? <Note>{problem}</Note> : <ActivityIndicator size="large" color={colors.chosen} />}
      {problem && <Button title="Back" onPress={() => router.dismissTo("/")} />}
    </SheetScreen>
  );
}
