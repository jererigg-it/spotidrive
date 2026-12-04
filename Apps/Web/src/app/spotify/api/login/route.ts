import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { clientID, redirectLink } from "@/../secret/details";
import { registerCook } from "@/app/spotify/util/cook";

const SCOPES = [
  "user-modify-playback-state",
  "user-read-currently-playing",
  "streaming",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

export async function GET() {
  const state = generateRandomString(16);

  const url = new URL("https://accounts.spotify.com/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientID,
    scope: SCOPES,
    redirect_uri: redirectLink,
    state: state,
  }).toString();

  // Remember the state so the callback can check Spotify sent back the same one
  // (stops someone else's login being slipped into this browser). 10 minutes.
  await registerCook("spotify_state", state, undefined, 600);

  return NextResponse.redirect(url);
}

function generateRandomString(length: number): string {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(
    { length },
    () => characters[randomInt(characters.length)],
  ).join("");
}
