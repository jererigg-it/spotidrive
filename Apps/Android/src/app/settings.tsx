// Settings: how the app looks, who this phone is signed in as, their Spotify
// connection, the server's address, and a box to send feedback.
import Constants from "expo-constants";
import { useState, type ReactNode } from "react";
import { Keyboard, Linking, Platform, Pressable, Text, View } from "react-native";
import { CONTACT_EMAIL, PRIVACY_URL } from "@/components/Agreement";
import { Line, SheetScreen } from "@/components/Layout";
import { Button, Field, Note, Title, useStyles } from "@/components/ui";
import { SPOTIFY_MANAGE_APPS_URL, account, errorText, spotify } from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { ANDROID_PACKAGE, builtPackage } from "@/lib/maps";
import { useSettings, useSpotifyCheck } from "@/lib/settings";
import { Icon } from "@/pictures/Icon";
import { ThemeCard } from "@/pictures/ThemeCard";
import { useTheme, useThemeChoice } from "@/theme/theme";
import type { ThemeName } from "@/theme/themes";

type Part = "spotify" | "server" | "account" | "feedback";

export default function SettingsScreen() {
  const { name, baseUrl, setBaseUrl, signOut, spotifyConnected, setSpotifyConnected } = useSettings();
  const { choice, choose } = useThemeChoice();
  /** The row that's open, showing what its button really does. */
  const [open, setOpen] = useState<Part | null>(null);
  const [draft, setDraft] = useState(baseUrl);
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [spotifyProblem, setSpotifyProblem] = useState<string | null>(null);
  const reached = useSpotifyCheck();

  const toggle = (part: Part) => () => setOpen(open === part ? null : part);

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
    if (res.ok) {
      setSpotifyConnected(false);
      setOpen(null);
    }
    setSpotifyProblem(res.ok ? null : `Couldn't disconnect: ${errorText(res)}`);
    setBusy(null);
  }

  async function leave() {
    setBusy("leave");
    await signOut(); // the join screen takes over
  }

  return (
    <SheetScreen title="Settings" back>
      <Title>Theme</Title>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 12 }}>
        <ThemeOption theme="road" label="Road" chosen={choice.theme === "road"} onPick={(theme) => choose({ theme })} />
        <ThemeOption theme="tape" label="Tape" chosen={choice.theme === "tape"} onPick={(theme) => choose({ theme })} />
      </View>
      <Line />
      <DarkSwitch on={choice.darkAtNight} onFlip={() => choose({ darkAtNight: !choice.darkAtNight })} />
      <Line />

      <SettingRow title="Spotify" detail={spotifyConnected === null ? (reached === false ? "Can't check without the server" : "Checking…") : spotifyConnected ? "Connected" : "Not connected"}>
        {/* Connecting is on the trip screen. */}
        {spotifyConnected && <SmallButton title="Disconnect" open={open === "spotify"} onPress={toggle("spotify")} />}
      </SettingRow>
      {open === "spotify" && spotifyConnected && (
        <>
          <Note>
            Disconnecting deletes your Spotify login from the server and stops the music. To remove{" "}
            {APP_NAME}&apos;s access completely, also remove it on Spotify&apos;s apps page.
          </Note>
          <Button title="Disconnect Spotify" onPress={disconnect} busy={busy === "disconnect"} />
          <Button title="Open Spotify's apps page" kind="quiet" height={52} onPress={() => Linking.openURL(SPOTIFY_MANAGE_APPS_URL)} />
          {spotifyProblem && <Note>{spotifyProblem}</Note>}
        </>
      )}
      <Line />

      <SettingRow title="Server" detail={reached === null ? "Checking…" : reached ? "Connected" : "Can't be reached"}>
        <SmallButton title="Change" open={open === "server"} onPress={toggle("server")} />
      </SettingRow>
      {open === "server" && (
        <>
          <Field label="Address" value={draft} onChangeText={setDraft} keyboardType="url" />
          <Button title="Test and save" onPress={check} busy={busy === "check"} disabled={!draft.trim()} />
          {answer && <Note>{answer}</Note>}
        </>
      )}
      <Line />

      <SettingRow title={`Signed in as ${name}`}>
        <SmallButton title="Sign out" open={open === "account"} onPress={toggle("account")} />
      </SettingRow>
      {open === "account" && (
        <>
          <Note>Signing out keeps your data on the server. You need a new invite code to come back.</Note>
          <Button title="Sign out of this phone" onPress={leave} busy={busy === "leave"} />
        </>
      )}
      <Line />

      <Feedback open={open === "feedback"} onToggle={toggle("feedback")} />
      <Line />

      <SettingRow title="Privacy policy">
        <SmallButton title="Read" onPress={() => void Linking.openURL(PRIVACY_URL)} />
      </SettingRow>
      <Line />
      <Note>
        Build: {builtPackage() ?? "unknown"}
        {builtPackage() !== ANDROID_PACKAGE && ` (expected ${ANDROID_PACKAGE})`}
      </Note>
    </SheetScreen>
  );
}

/** The longest message the server takes (feedback.ts). */
const MAX_MESSAGE = 2000;

/** Like "samsung SM-S911B". */
function phoneModel() {
  return Platform.OS === "android" ? `${Platform.constants.Brand} ${Platform.constants.Model}` : Platform.OS;
}

/** Always on the screen, so what's typed is still there after closing the row. */
function Feedback({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const styles = useStyles();
  const { baseUrl } = useSettings();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function type(text: string) {
    setMessage(text);
    setSent(false);
  }

  async function send() {
    Keyboard.dismiss();
    setBusy(true);
    setProblem(null);
    const res = await account.sendFeedback(baseUrl, {
      message,
      appVersion: Constants.expoConfig?.version,
      phone: phoneModel(),
    });
    if (res.ok) setMessage("");
    // errorText's advice for status 0 is about Tailscale, which testers don't have.
    else setProblem(res.status === 0 ? "The server can't be reached." : errorText(res));
    setSent(res.ok);
    setBusy(false);
  }

  return (
    <>
      <SettingRow title="Feedback" detail="Problems and ideas">
        <SmallButton title="Write" open={open} onPress={onToggle} />
      </SettingRow>
      {open && (
        <>
          <Field
            label="What happened, or what would you change?"
            value={message}
            onChangeText={type}
            editable={!busy}
            multiline
            maxLength={MAX_MESSAGE}
            autoCapitalize="sentences"
            autoCorrect
            style={[styles.input, { minHeight: 130, paddingVertical: 14, textAlignVertical: "top" }]}
          />
          <Note>Sent with your name, the time, your app version and your phone model.</Note>
          <Button title="Send feedback" onPress={send} busy={busy} disabled={!message.trim()} />
          {sent && <Note>Thanks, sent.</Note>}
          {problem && (
            <Text style={styles.note} selectable>
              Not sent. {problem} Your message is still here: try again later, or email it to {CONTACT_EMAIL}.
            </Text>
          )}
        </>
      )}
    </>
  );
}

type ThemeOptionProps = { theme: ThemeName; label: string; chosen: boolean; onPick: (theme: ThemeName) => void };

/** One theme, as a small picture. Tapping it changes the whole app at once. */
function ThemeOption({ theme, label, chosen, onPick }: ThemeOptionProps) {
  const { colors, radius, fonts } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: chosen }}
      onPress={() => onPick(theme)}
      style={{
        flex: 1,
        padding: 6,
        paddingBottom: 0,
        borderWidth: 4,
        borderColor: chosen ? colors.chosen : colors.line,
        borderRadius: radius.button,
      }}
    >
      <ThemeCard theme={theme} />
      <View style={{ minHeight: 46, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: colors.text, fontFamily: fonts.bold, fontSize: 18 }}>{label}</Text>
        {chosen && <Icon name="tick" size={26} color={colors.text} />}
      </View>
    </Pressable>
  );
}

function DarkSwitch({ on, onFlip }: { on: boolean; onFlip: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Dark at night" accessibilityState={{ checked: on }} onPress={onFlip}>
      <SettingRow title="Dark at night" detail="Follows your phone">
        <View style={{ width: 60, height: 36, borderRadius: 18, padding: 4, backgroundColor: on ? colors.chosen : colors.off }}>
          <View
            style={{ width: 28, height: 28, borderRadius: 14, marginLeft: on ? 24 : 0, backgroundColor: on ? colors.chosenText : colors.sheet }}
          />
        </View>
      </SettingRow>
    </Pressable>
  );
}

function SettingRow({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.body, { fontSize: 17 }]}>{title}</Text>
        {detail && <Text style={styles.note}>{detail}</Text>}
      </View>
      {children}
    </View>
  );
}

function SmallButton({ title, onPress, open }: { title: string; onPress: () => void; open?: boolean }) {
  return <Button title={open ? "Close" : title} onPress={onPress} kind="quiet" height={48} />;
}
