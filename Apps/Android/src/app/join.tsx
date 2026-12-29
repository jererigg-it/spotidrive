// The only screen a signed-out phone sees: enter an invite code once.
import { useState } from "react";
import { ScrollView } from "react-native";
import { Agreement } from "@/components/Agreement";
import { Button, Field, Note, Section, styles } from "@/components/ui";
import { DEFAULT_URL, useSettings } from "@/lib/settings";

export default function JoinScreen() {
  const { join } = useSettings();
  const [url, setUrl] = useState(DEFAULT_URL);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setProblem(await join(url, code)); // null = joined, and this screen goes away
    setBusy(false);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
    >
      <Section title="Welcome">
        <Note>Enter the server address and invite code you were sent. You only do this once.</Note>
        <Field
          label="Server address"
          value={url}
          onChangeText={setUrl}
          keyboardType="url"
          placeholder="https://…"
        />
        <Field
          label="Invite code"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          placeholder="ABCD-2345"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Agreement />
        <Button title="Join" onPress={submit} busy={busy} disabled={!url.trim() || !code.trim()} />
        {problem && <Note>{problem}</Note>}
      </Section>
    </ScrollView>
  );
}
