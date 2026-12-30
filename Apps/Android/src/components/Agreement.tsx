// What people agree to by joining. Spotify requires both of these to be shown
// before anyone signs up (Developer Terms V.11 and V.12, December 2026).
import { useState } from "react";
import { Linking } from "react-native";
import { Button, Note } from "@/components/ui";
import { APP_NAME } from "@/lib/appName";

/** The published copy of docs/privacy-policy.md. */
export const PRIVACY_URL = "https://gist.github.com/M3LTY0/7b5df9500b9622496a18a6270af87ac7";
/** The contact address in the policy. */
export const CONTACT_EMAIL = "jererigg@gmail.com";

const TERMS = [
  `${APP_NAME} is a free, personal project in testing. It may change, stop working or be withdrawn at any time.`,
  "It's provided as it is. As far as the law allows, there are no warranties of any kind, including implied warranties of merchantability, fitness for a particular purpose and non-infringement. Nothing here is a warranty or promise made on behalf of Spotify.",
  "Times and routes can be wrong. Don't rely on them for your safety, and don't use the app while you're driving or cycling: set it up before you leave.",
  "You need to be 16 or over and have your own Spotify Premium account.",
  "You may not modify or make works based on the Spotify Platform, the Spotify Service or Spotify content.",
  "You may not decompile, reverse-engineer or disassemble the Spotify Platform, the Spotify Service or Spotify content, or otherwise reduce them to source code, to the full extent the law allows this limit.",
  `The developer of ${APP_NAME} is responsible for it. Spotify, Google and other third parties are not, and have no liability for it.`,
  "Spotify is a third-party beneficiary of these terms and may enforce them directly.",
  "Google Maps features are subject to the Google Maps/Google Earth Additional Terms of Service and the Google Privacy Policy.",
];

export function Agreement() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Note>By tapping Join, you agree to the terms of use and confirm you&apos;ve read the privacy policy.</Note>
      <Button title="Read the privacy policy" onPress={() => Linking.openURL(PRIVACY_URL)} kind="quiet" height={52} />
      <Button title={open ? "Hide the terms of use" : "Read the terms of use"} onPress={() => setOpen(!open)} kind="quiet" height={52} />
      {open && TERMS.map((term, i) => <Note key={i}>{`${i + 1}. ${term}`}</Note>)}
    </>
  );
}
