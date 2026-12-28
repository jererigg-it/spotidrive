import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * The Spotify tokens, kept in one file on the backend instead of browser
 * cookies, so every caller (PC browser or phone) uses the same login.
 * Single user: whoever can reach the backend uses these tokens.
 * The file is in Apps/Web/data/, which is gitignored.
 */
export interface SpotifyTokens {
  access: string;
  refresh: string;
  expiresAt: number; // when the access token expires, in ms since 1970 (Date.now() style)
}

const FILE = path.join(process.cwd(), "data", "spotify-tokens.json");

/** The saved tokens, or null when there are none (never logged in, logged out, or a broken file). */
export async function readTokens(): Promise<SpotifyTokens | null> {
  try {
    const text = await fs.readFile(FILE, "utf8");
    const t = JSON.parse(text);
    // Check the shape: JSON.parse returns `any`, so TypeScript can't.
    if (
      typeof t?.access === "string" &&
      typeof t?.refresh === "string" &&
      typeof t?.expiresAt === "number"
    ) {
      return t;
    }
    return null;
  } catch {
    // No file yet, or it isn't valid JSON: treat both as "not logged in".
    // Logging in again writes a fresh file over a broken one.
    return null;
  }
}

/** Save (or replace) the tokens. */
export async function saveTokens(tokens: SpotifyTokens): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  // Write to a temporary file, then rename it over the real one. A rename is
  // all-or-nothing, so a crash mid-write can't leave a half-written file.
  const tmp = FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(tokens, null, 2), "utf8");
  await fs.rename(tmp, FILE);
}

/** Delete the tokens (logout). Not an error if there are none. */
export async function clearTokens(): Promise<void> {
  await fs.rm(FILE, { force: true });
}
