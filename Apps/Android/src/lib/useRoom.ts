// How much music still fits the trip, for the playlist and song screens.
import { useState } from "react";
import { drive, errorText } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";

const REFRESH_MS = 30_000; // each check asks Spotify what's playing
// The time is shown in minutes, so smaller changes aren't worth redrawing for.
const STEP_MS = 30_000;

export type Room = {
  /** Null until there's an estimate. */
  value: number | null;
  overlapMs: number;
  trip: boolean;
  error: string | null;
  loaded: boolean;
};

/** Asked every 30 s while the screen is showing. */
export function useRoom(baseUrl: string): Room {
  const [room, setRoom] = useState<Room>({
    value: null,
    overlapMs: 0,
    trip: false,
    error: null,
    loaded: false,
  });

  usePolling(async () => {
    const res = await drive.room(baseUrl);
    setRoom((before) => {
      if (!res.ok || !res.body || typeof res.body !== "object") {
        return { ...before, error: errorText(res) };
      }
      const { trip, roomMs, overlapMs } = res.body;
      const value = roomMs === null ? null : Math.round(roomMs / STEP_MS) * STEP_MS;
      const same =
        before.loaded &&
        before.error === null &&
        before.value === value &&
        before.trip === trip &&
        before.overlapMs === overlapMs;
      return same ? before : { value, overlapMs, trip, error: null, loaded: true };
    });
  }, REFRESH_MS);
  return room;
}
