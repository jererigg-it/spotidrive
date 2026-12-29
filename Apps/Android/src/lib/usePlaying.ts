// What Spotify is playing, while the trip is showing.
import { useState } from "react";
import { spotify, type ApiResult, type NowPlaying } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";

const REFRESH_MS = 30_000; // each check asks Spotify

export function usePlaying(baseUrl: string) {
  const [seen, setSeen] = useState<{ result: ApiResult<NowPlaying>; at: number } | null>(null);
  usePolling(async () => {
    const result = await spotify.playing(baseUrl);
    setSeen({ result, at: Date.now() });
  }, REFRESH_MS);

  const body = seen?.result.ok ? seen.result.body : null;
  const playing = body && typeof body === "object" ? body : null;
  const item = playing?.item ?? null;
  // Allow for the time since the last check.
  const since = seen && playing?.is_playing ? Date.now() - seen.at : 0;
  return {
    /** Null until the first answer. */
    result: seen?.result ?? null,
    item,
    isPlaying: playing?.is_playing ?? false,
    /** What's left of this song. */
    leftMs: item ? Math.max(0, item.duration_ms - (playing?.progress_ms ?? 0) - since) : 0,
  };
}
export type Playing = ReturnType<typeof usePlaying>;
