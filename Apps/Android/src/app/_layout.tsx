import { router, Stack, usePathname } from "expo-router";
import { useIncomingShare } from "expo-sharing";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Pressable, Text } from "react-native";
import { colors } from "@/components/ui";
import { APP_NAME } from "@/lib/appName";
import { SettingsProvider, useSettings } from "@/lib/settings";

/**
 * Opens the Share screen whenever text has been shared to the app.
 * +native-intent.ts handles this when the app is already running, but on a
 * cold start the dev-client launcher swallows the spotidrive://expo-sharing
 * link (the app opens at spotidrive:///). expo-sharing still holds the shared
 * payload natively, so checking for it here works for cold and warm starts.
 */
function OpenShareScreen() {
  const { sharedPayloads } = useIncomingShare();
  const pathname = usePathname();
  const text = sharedPayloads.find((p) => p.value?.trim())?.value ?? null;
  // Redirect once per shared text, so backing out of an error doesn't loop.
  const redirected = useRef<string | null>(null);

  useEffect(() => {
    if (!text) {
      redirected.current = null;
      return;
    }
    if (pathname === "/share" || redirected.current === text) return;
    redirected.current = text;
    router.push("/share");
  }, [text, pathname]);

  return null;
}

/** Top right of the trip screen. A plain glyph, so no icon library is needed. */
function SettingsButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onPress={() => router.push("/settings")}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <Text style={{ color: colors.text, fontSize: 24 }}>⚙</Text>
    </Pressable>
  );
}

/** Until the phone has joined, the join screen is the only one that exists. */
function Screens() {
  const signedIn = useSettings().name !== null;
  return (
    <>
      {signedIn && <OpenShareScreen />}
      <Stack>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" options={{ title: APP_NAME, headerRight: SettingsButton }} />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
          <Stack.Screen name="share" options={{ title: "Shared destination" }} />
          <Stack.Screen name="add-song" options={{ title: "Add a song" }} />
          <Stack.Screen name="drive-music" options={{ title: "Trip music" }} />
          <Stack.Screen name="spotify-login" options={{ title: "Spotify" }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="join" options={{ title: APP_NAME }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <StatusBar style="dark" />
      <Screens />
    </SettingsProvider>
  );
}
