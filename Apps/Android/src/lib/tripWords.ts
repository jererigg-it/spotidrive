// The trip in plain words, for headings. No React here, so it can be tested.
import type { TripView } from "./api";
import { minutes } from "./minutes";
import { isLive } from "./tripStep";

export function clock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

type Trip = Pick<TripView, "state" | "mode" | "createdAt" | "destination" | "latest" | "remainingSeconds">;

/** The place as it was typed. Google's place ids mean nothing to a person, so those are left out. */
export const placeOf = (trip: Pick<Trip, "destination"> | null) => trip?.destination.destination ?? null;

/** The time left, or null when there isn't one to show. Allows for the time since Google's last update. */
export function timeLeftMs(trip: Trip | null, now = Date.now()): number | null {
  return trip && isLive(trip, now) && trip.remainingSeconds != null ? trip.remainingSeconds * 1000 : null;
}

/** The big words at the top of the trip: how long is left, or what it's waiting for. */
export function tripHeading(trip: Trip | null, now = Date.now()): string {
  const left = timeLeftMs(trip, now);
  if (left !== null) return minutes(left);
  if (!trip) return "Music's on";
  if (trip.state === "ARRIVED") return "You're here";
  if (!isLive(trip, now)) return "Trip over";
  if (trip.state === "NEW") return trip.mode === "drive" ? "Waiting for Maps" : "Finding you";
  return "On the way";
}

/**
 * "Calgary Tower" and " at 5:42", with whatever part of it is known. They're kept
 * apart so a long address can be cut short without losing the time.
 */
export function whereAndWhen(trip: Trip | null, now = Date.now(), at = clock): [where: string, when: string] | null {
  const place = placeOf(trip);
  if (trip?.state === "ARRIVED") {
    const time = trip.latest && at(Date.parse(trip.latest.observedAt));
    if (!place) return time ? [`Arrived at ${time}`, ""] : null;
    return [place, time ? `, ${time}` : ""];
  }
  const left = timeLeftMs(trip, now);
  if (left === null) return place ? [place, ""] : null;
  const time = at(now + left);
  return place ? [place, ` at ${time}`] : [`Arriving about ${time}`, ""];
}
