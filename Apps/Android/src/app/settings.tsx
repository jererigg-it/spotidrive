// Settings, opened from the button on the trip screen: who this phone is signed in as, their Spotify connection, and
// the server's address.
import { useState } from "react";
import { Linking, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PRIVACY_URL } from "@/components/Agreement";
import { Button, Field, Note, Row, Section, styles } from "@/components/ui";
import { SPOTIFY_MANAGE_APPS_URL, account, errorText, spotify } from "@/lib/api";
import { ANDROID_PACKAGE, builtPackage } from "@/lib/maps";
import { APP_NAME } from "@/lib/appName";
import { useSettings, useSpotifyCheck } from "@/lib/settings";

export default function SettingsScreen() {
  const { name, baseUrl, setBaseUrl, signOut, spotifyConnected, setSpotifyConnected } = useSettings();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(baseUrl);
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [spotifyProblem, setSpotifyProblem] = useState<string | null>(null);
  useSpotifyCheck();

  async function check() {
    setBusy("check");
    const url = draft.trim();
    const res = await account.me(url);
    // Only keep an address that knows this phone, so a typo can't lock it out.
    if (res.ok) setBaseUrl(url);
    setAnswer(res.ok ? `Connected in ${res.ms} ms.` : `Not saved. ${errorText(res)}`);
    setBusy(null);
  }

  async function disconnect() {
    setBusy("disconnect");
    const res = await spotify.logout(baseUrl);
    if (res.ok) setSpotifyConnected(false);
    setSpotifyProblem(res.ok ? null : `Couldn't disconnect: ${errorText(res)}`);
    setBusy(null);
  }

  async function leave() {
    setBusy("leave");
    await signOut(); // the join screen takes over
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.scroll, { paddingBottom: 24 + insets.bottom }]}>
      <Section title="Account">
        <Row label="Signed in as" value={name} />
        <Note>Signing out keeps your data on the server. You need a new invite code to come back.</Note>
        <Button title="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL)} secondary />
        <Button title="Sign out of this phone" onPress={leave} busy={busy === "leave"} secondary />
      </Section>

      {/* Connecting is on the trip screen, so this only shows once that's done. */}
      {spotifyConnected && (
        <Section title="Spotify">
          <Row label="Status" value="Connected" />
          <Note>
            Disconnecting deletes your Spotify login from the server and stops the music. To remove{" "}
            {APP_NAME}&apos;s access completely, also remove it on Spotify&apos;s apps page.
          </Note>
          <Button title="Disconnect Spotify" onPress={disconnect} busy={busy === "disconnect"} secondary />
          <Button
            title="Open Spotify's apps page"
            secondary
            onPress={() => Linking.openURL(SPOTIFY_MANAGE_APPS_URL)}
          />
          {spotifyProblem && <Note>{spotifyProblem}</Note>}
        </Section>
      )}

      <Section title="Server">
        <Field label="Address" value={draft} onChangeText={setDraft} keyboardType="url" />
        <Button title="Test and save" onPress={check} busy={busy === "check"} disabled={!draft.trim()} />
        {answer && <Note>{answer}</Note>}
      </Section>

      <Section title="Build">
        <Row label="Expected package" value={ANDROID_PACKAGE} />
        <Row label="This build" value={builtPackage() ?? "unknown"} />
      </Section>
    </ScrollView>
  );
}
