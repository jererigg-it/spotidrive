import { db } from "@/app/account/util/db";
import { lock, unlock } from "@/app/account/util/vault";

/**
 * The Spotify tokens, one login per user. They stay on the backend, encrypted
 * in the database, and are never sent to the phone.
 */
export interface SpotifyTokens {
  access: string;
  refresh: string;
  expiresAt: number; // when the access token expires, in ms since 1970 (Date.now() style)
}

/** The user's tokens, or null when there are none (never connected, disconnected, or unreadable). */
export async function readTokens(userId: string): Promise<SpotifyTokens | null> {
  const row = db().prepare("SELECT tokens FROM spotify_logins WHERE user_id = ?").get(userId);
  const text = row ? unlock(row.tokens as string, userId) : null;
  return text === null ? null : (JSON.parse(text) as SpotifyTokens);
}

/** Save (or replace) the user's tokens. */
export async function saveTokens(userId: string, tokens: SpotifyTokens): Promise<void> {
  db()
    .prepare("INSERT OR REPLACE INTO spotify_logins (user_id, tokens) VALUES (?, ?)")
    .run(userId, lock(JSON.stringify(tokens), userId));
}

/** Delete the user's tokens (disconnect). Not an error if there are none. */
export async function clearTokens(userId: string): Promise<void> {
  db().prepare("DELETE FROM spotify_logins WHERE user_id = ?").run(userId);
}
