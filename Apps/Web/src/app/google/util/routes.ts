// Server-only: asks Google's Routes API how long it takes from here.
// Uses the same sign-in as Navigation Connect. Plain walking, cycling and
// transit requests are in the cheapest tier (10,000 a month free, Dec 2026).
import { googleToken } from "@/app/google/util/navconnect";
import { FIELDS, readPlan, toWaypoint, type Destination, type Point, type RouteMode, type RoutePlan } from "./routePlan";

const URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
const TIMEOUT_MS = 10_000;
const MODES: Record<RouteMode, string> = { walk: "WALK", bicycle: "BICYCLE", transit: "TRANSIT" };

/** The way there, or null if Google finds none. Throws if Google can't answer. */
export async function askGoogle(
  from: Point,
  to: Destination,
  mode: RouteMode,
  leaving: number,
): Promise<RoutePlan | null> {
  const res = await fetch(URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${await googleToken()}`,
      "X-Goog-User-Project": process.env.GOOGLE_CLOUD_PROJECT ?? "",
      "X-Goog-FieldMask": FIELDS,
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
      destination: toWaypoint(to),
      travelMode: MODES[mode],
      ...(mode === "transit" ? { departureTime: new Date(leaving).toISOString() } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const status = (await res.json().catch(() => null))?.error?.status;
    throw new Error(`Google Routes ${res.status} ${status ?? ""}`.trim());
  }
  return readPlan(await res.json());
}
