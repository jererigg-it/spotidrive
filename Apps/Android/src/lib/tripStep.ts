// Which step the trip screen shows. It isn't stored anywhere: it's worked out from
// what the server says, so restarting the app mid-trip loses nothing.
import type { TripView } from "./api";

/**
 * where = choose a destination, maps = waiting for navigation to start,
 * music = choose what to play, going = the music is running.
 */
export type TripStep = "where" | "maps" | "music" | "going";

// A trip is still worth following while Google can still report on it:
// not finished, and younger than the 12 h a Navigation Connect trip lives.
const LIVE_STATES = new Set(["NEW", "ENROUTE", "SUSPENDED"]);
const TRIP_LIFETIME_MS = 12 * 60 * 60 * 1000;

type Trip = Pick<TripView, "state" | "mode" | "createdAt">;

export function isLive(trip: Trip, now = Date.now()): boolean {
  return LIVE_STATES.has(trip.state) && now - Date.parse(trip.createdAt) < TRIP_LIFETIME_MS;
}

export function tripStep(trip: Trip | null, musicOn: boolean, now = Date.now()): TripStep {
  if (musicOn) return "going"; // also just after arriving, while the last song finishes
  if (!trip || !isLive(trip, now)) return "where";
  // Until Maps is navigating, there's no time to fit the songs to.
  return trip.mode === "drive" && trip.state === "NEW" ? "maps" : "music";
}
