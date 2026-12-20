import { clientID, clientSecret } from "@/../secret/details";
import { clearTokens, readTokens, saveTokens } from "@/app/spotify/util/tokenStore";

// Refresh a minute early, so a token can't expire between this check and
// the Spotify call that uses it.
const EARLY_MS = 60_000;

/**
 * Returns a usable access token, refreshing it if it has expired. Returns
 * undefined when the user has to log in again: no saved tokens, or Spotify
 * refused the refresh token (revoked / expired / app access removed).
 */
export async function RefreshToken(): Promise<string | undefined> {
  const tokens = await readTokens();
  if (tokens === null) {
    return undefined;
  }

  if (Date.now() < tokens.expiresAt - EARLY_MS) {
    return tokens.access;
  }

  const data = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization:
        "Basic " + Buffer.from(clientID + ":" + clientSecret).toString("base64"),
    },
    body: new URLSearchParams({
      refresh_token: tokens.refresh,
      grant_type: "refresh_token",
    }),
  });

  if (!data.ok) {
    const reply = await data.json().catch(() => ({}));
    // invalid_grant = the refresh token is dead; drop the tokens so we stop
    // retrying on every request. Other failures (Spotify down) keep them.
    if (reply.error === "invalid_grant") {
      await clearTokens();
    }
    console.warn("[spotify] token refresh failed:", data.status, reply.error ?? "");
    return undefined;
  }

  const reply = await data.json();
  await saveTokens({
    access: reply.access_token,
    // Spotify sometimes rotates the refresh token: keep the new one if sent,
    // else the one we already have.
    refresh: reply.refresh_token ?? tokens.refresh,
    expiresAt: Date.now() + reply.expires_in * 1000,
  });
  return reply.access_token;
}
