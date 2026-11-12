import { randomInt } from "node:crypto";
import {clientID, redirectLink} from "@/../secret/details"

export async function GET(request: Request) {
  const client_id = clientID; 
  const redirect = redirectLink;
  const state = generateRandomString(16);
  const scope = 'user-modify-playback-state user-read-currently-playing streaming';
  const url = new URL("https://accounts.spotify.com/authorize");
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: client_id,
    scope: scope,
    redirect_uri: redirect,
    state: state
  })

  url.search = params.toString();


  return Response.redirect(url)
}

function generateRandomString(length: number): string {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(
    { length },
    () => characters[randomInt(characters.length)],
  ).join("");


}
