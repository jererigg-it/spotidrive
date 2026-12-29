import { router, Stack, usePathname } from "expo-router";
import { useIncomingShare } from "expo-sharing";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { SettingsProvider, useSettings } from "@/lib/settings";
import { ThemeProvider, useTheme } from "@/theme/theme";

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
    if (redirected.current === text) return;
    if (pathname === "/share") {
      redirected.current = text;
      return;
    }
    // +native-intent.ts may be opening it already, so give that a moment.
    const timer = setTimeout(() => {
      redirected.current = text;
      router.push("/share");
    }, 500);
    return () => clearTimeout(timer);
  }, [text, pathname]);

  return null;
}

/** Until the phone has joined, the join screen is the only one that exists. */
function Screens() {
  const signedIn = useSettings().name !== null;
  const { statusBar, colors } = useTheme();
  return (
    <>
      <StatusBar style={statusBar} />
      {signedIn && <OpenShareScreen />}
      {/* Every screen draws its own heading. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="share" />
          <Stack.Screen name="add-song" />
          <Stack.Screen name="drive-music" />
          <Stack.Screen name="spotify-login" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="join" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <Screens />
      </SettingsProvider>
    </ThemeProvider>
  );
}
