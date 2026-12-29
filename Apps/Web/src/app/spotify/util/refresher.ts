import { clientID, clientSecret } from "@/../secret/details";
import { clearTokens, readTokens, saveTokens, type SpotifyTokens } from "@/app/spotify/util/tokenStore";

// Refresh a minute early, so a token can't expire between this check and
// the Spotify call that uses it.
const EARLY_MS = 60_000;

// Refreshes under way, by user. The app and the DJ can both need one at the
// same moment, and Spotify may replace the refresh token each time, which
// would make the second request fail and log the user out.
const g = globalThis as typeof globalThis & {
  __spotidriveRefreshes?: Map<string, Promise<string | undefined>>;
};
const refreshes = (g.__spotidriveRefreshes ??= new Map());

/**
 * Returns a usable access token for this user, refreshing it if it has
 * expired. Returns undefined when they have to connect Spotify again: no saved
 * tokens, or Spotify refused the refresh token (revoked / expired / app access
 * removed).
 */
export async function RefreshToken(userId: string): Promise<string | undefined> {
  const tokens = await readTokens(userId);
  if (tokens === null) {
    return undefined;
  }

  if (Date.now() < tokens.expiresAt - EARLY_MS) {
    return tokens.access;
  }

  let refresh = refreshes.get(userId);
  if (!refresh) {
    refresh = askSpotify(userId, tokens).finally(() => refreshes.delete(userId));
    refreshes.set(userId, refresh);
  }
  return refresh;
}

async function askSpotify(userId: string, tokens: SpotifyTokens): Promise<string | undefined> {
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
  const reply = await data.json().catch(() => ({}));

  // The user may have disconnected or connected again while we waited. If so,
  // this answer is about an old login and mustn't replace or delete anything.
  const now = await readTokens(userId);
  if (now?.refresh !== tokens.refresh) return now?.access;

  if (!data.ok) {
    // invalid_grant = the refresh token is dead; drop the tokens so we stop
    // retrying on every request. Other failures (Spotify down) keep them.
    if (reply.error === "invalid_grant") {
      await clearTokens(userId);
    }
    console.warn("[spotify] token refresh failed:", data.status, reply.error ?? "");
    return undefined;
  }

  await saveTokens(userId, {
    access: reply.access_token,
    // Spotify sometimes rotates the refresh token: keep the new one if sent,
    // else the one we already have.
    refresh: reply.refresh_token ?? tokens.refresh,
    expiresAt: Date.now() + reply.expires_in * 1000,
  });
  return reply.access_token;
}
