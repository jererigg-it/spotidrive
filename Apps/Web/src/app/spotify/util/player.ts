// Spotify player calls for a user's drive DJ, which runs without a request to
// answer: problems are thrown as SpotifyError instead of returned as responses.
import { RefreshToken } from "@/app/spotify/util/refresher";

const PLAYER = "https://api.spotify.com/v1/me/player";
const TIMEOUT_MS = 10_000;

export class SpotifyError extends Error {
  status: number;
  /** How long Spotify asked us to wait (429 only). */
  retryAfterMs: number | null;
  /** Used up the quota: Spotify says not to retry automatically. */
  quota: boolean;

  constructor(status: number, message: string, retryAfterMs: number | null = null, quota = false) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.quota = quota;
  }
}

async function call(userId: string, method: string, path: string): Promise<Response> {
  const token = await RefreshToken(userId);
  if (token === undefined) throw new SpotifyError(401, "Spotify isn't connected");

  const res = await fetch(PLAYER + path, {
    method,
    headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) return res;

  const error = (await res.json().catch(() => null))?.error;
  const seconds = Number(res.headers.get("retry-after"));
  throw new SpotifyError(
    res.status,
    `Spotify ${res.status}: ${error?.message ?? "request failed"}`,
    seconds > 0 ? seconds * 1000 : null,
    error?.reason === "QUOTA_EXCEEDED",
  );
}

/** What's playing and how much of it is left, or null if nothing is. */
export async function currentSong(userId: string) {
  const res = await call(userId, "GET", "/currently-playing");
  if (res.status === 204) return null;
  const reply = await res.json();
  const known = reply.item && typeof reply.progress_ms === "number";
  return {
    isPlaying: reply.is_playing === true,
    song: known
      ? {
          // Spotify may swap in another copy of a track; linked_from is the
          // one that was asked for, so we recognise the songs we queued.
          uri: (reply.item.linked_from?.uri ?? reply.item.uri) as string,
          name: reply.item.name as string,
          leftMs: Math.max(0, reply.item.duration_ms - reply.progress_ms),
          playedMs: reply.progress_ms as number,
        }
      : null,
  };
}

export async function addToQueue(userId: string, uri: string): Promise<void> {
  await call(userId, "POST", "/queue?" + new URLSearchParams({ uri }));
}

export async function pausePlayback(userId: string): Promise<void> {
  await call(userId, "PUT", "/pause");
}
