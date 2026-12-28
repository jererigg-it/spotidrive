// Pure sums for trips that aren't driven (no imports, so it can be tested with
// `node --test`): what Google's Routes API said, and whether someone is on the
// bus it had in mind.

/** How a trip is made. Driving is followed by Navigation Connect instead. */
export type RouteMode = "walk" | "bicycle" | "transit";
export const ROUTE_MODES: readonly RouteMode[] = ["walk", "bicycle", "transit"];

export function isRouteMode(value: unknown): value is RouteMode {
  return (ROUTE_MODES as readonly unknown[]).includes(value);
}

export type Point = { lat: number; lng: number };
export type Destination = { placeId: string } | { destination: string };

/** One bus, train or ferry. Times are in ms since 1970. */
export type Ride = { from: Point; to: Point; departs: number; arrives: number };

export type RoutePlan = {
  /** Time on the move. Leaves out waiting for the first ride. */
  movingMs: number;
  metres: number;
  end: Point;
  rides: Ride[];
  /** Walking after the last ride. */
  lastWalkMs: number;
  /** The place Google took a typed destination to mean. */
  placeId?: string;
};

const MIN = 60_000;

/** When someone setting off at `leaving` gets there. */
export function arrivalTime(plan: RoutePlan, leaving: number): number {
  const last = plan.rides.at(-1);
  // With a timetable, count back from the last stop: Google's own total leaves
  // out the wait for the first ride.
  return last ? last.arrives + plan.lastWalkMs : leaving + plan.movingMs;
}

/** Straight-line distance (haversine). */
export function metresBetween(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

// ---- On board or not --------------------------------------------------------

/** Close enough to a stop to be at it, allowing for poor GPS between buildings. */
const AT_STOP_M = 250;
/** How long after its departure time a ride may still be about to leave. */
const LATE_START_MS = 4 * MIN;
/** Faster than this (metres a second) and they aren't on foot. */
export const TOO_FAST_TO_WALK = 3;
/** A ride this overdue isn't the one they're on. */
const OVERDUE_MS = 15 * MIN;

/**
 * The ride they're most likely on (or about to board), or null if they're on
 * foot, waiting, or missed it. Asking Google again from a moving bus would tell
 * them to get off and wait for the next one, so while on a ride we keep to the
 * plan it belongs to.
 */
export function rideNow(plan: RoutePlan, here: Point & { speed?: number | null }, now: number): Ride | null {
  const moving = (here.speed ?? 0) > TOO_FAST_TO_WALK; // still on board, however near the stop
  for (const ride of plan.rides) {
    if (now < ride.departs - MIN) return null; // still time before it leaves
    const toGo = metresBetween(here, ride.to);
    if (toGo <= AT_STOP_M && !moving && now >= ride.arrives - 5 * MIN) continue; // got off: what's next?
    if (now > ride.arrives + OVERDUE_MS) return null;
    if (now <= ride.departs + LATE_START_MS) return ride;
    // By now they should be well on their way, between the two stops.
    const gone = metresBetween(here, ride.from);
    const whole = metresBetween(ride.from, ride.to);
    return gone > AT_STOP_M && gone + toGo <= 1.6 * whole + 600 ? ride : null;
  }
  return null;
}

/** When they get there, given the ride they're on and how far it still has to go. */
export function arrivalOnBoard(plan: RoutePlan, ride: Ride, here: Point, now: number): number {
  const metresPerMs = metresBetween(ride.from, ride.to) / (ride.arrives - ride.departs);
  // If it can't be there on time even at half as fast again, it's running late.
  const soonest = now + metresBetween(here, ride.to) / (metresPerMs * 1.5);
  return arrivalTime(plan, now) + Math.max(0, soonest - ride.arrives);
}

// ---- Talking to Google ------------------------------------------------------

/** Only what readPlan uses. Asking for less keeps replies small and in the cheapest tier. */
export const FIELDS = [
  "routes.duration",
  "routes.distanceMeters",
  "routes.legs.endLocation",
  "routes.legs.steps.travelMode",
  "routes.legs.steps.staticDuration",
  "routes.legs.steps.transitDetails.stopDetails",
  "geocodingResults.destination.placeId",
].join(",");

type LatLng = { latLng: { latitude: number; longitude: number } };
type Step = {
  travelMode?: string;
  staticDuration?: string;
  transitDetails?: {
    stopDetails: {
      departureStop: { location: LatLng };
      arrivalStop: { location: LatLng };
      departureTime: string;
      arrivalTime: string;
    };
  };
};
export type RoutesReply = {
  geocodingResults?: { destination?: { placeId?: string } };
  routes?: {
    duration?: string;
    distanceMeters?: number;
    legs?: { endLocation: LatLng; steps?: Step[] }[];
  }[];
};

const point = ({ latLng }: LatLng): Point => ({ lat: latLng.latitude, lng: latLng.longitude });
const ms = (duration: string | undefined) => Math.round(Number.parseFloat(duration ?? "0") * 1000);

/** Null if Google found no way there. */
export function readPlan(reply: RoutesReply): RoutePlan | null {
  const route = reply.routes?.[0];
  const leg = route?.legs?.[0];
  if (!route || !leg) return null;
  const steps = leg.steps ?? [];
  const rides = steps.flatMap(({ transitDetails }) =>
    transitDetails
      ? [{
          from: point(transitDetails.stopDetails.departureStop.location),
          to: point(transitDetails.stopDetails.arrivalStop.location),
          departs: Date.parse(transitDetails.stopDetails.departureTime),
          arrives: Date.parse(transitDetails.stopDetails.arrivalTime),
        }]
      : [],
  );
  const lastRide = steps.findLastIndex((step) => step.transitDetails);
  return {
    movingMs: ms(route.duration),
    metres: route.distanceMeters ?? 0, // Google leaves out zeros
    end: point(leg.endLocation),
    rides,
    lastWalkMs: steps.slice(lastRide + 1).reduce((sum, step) => sum + ms(step.staticDuration), 0),
    placeId: reply.geocodingResults?.destination?.placeId,
  };
}

export function toWaypoint(dest: Destination) {
  if ("placeId" in dest) return { placeId: dest.placeId };
  const pair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(dest.destination.trim());
  return pair
    ? { location: { latLng: { latitude: Number(pair[1]), longitude: Number(pair[2]) } } }
    : { address: dest.destination };
}

const MAPS_MODE: Record<RouteMode, string> = { walk: "walking", bicycle: "bicycling", transit: "transit" };

/**
 * Opens Google Maps with directions for this mode. No trip token: Maps doesn't
 * report back. `placeId` is the place Google chose for a typed name, so that
 * Maps goes there too instead of asking which one was meant.
 */
export function buildDirectionsUrl(dest: Destination, mode: RouteMode, placeId?: string): string {
  const p = new URLSearchParams({ api: "1", travelmode: MAPS_MODE[mode], dir_action: "navigate" });
  // Maps wants some text as well as a place id, and uses the id.
  p.set("destination", "placeId" in dest ? "Destination" : dest.destination);
  const place = "placeId" in dest ? dest.placeId : placeId;
  if (place) p.set("destination_place_id", place);
  return `https://www.google.com/maps/dir/?${p}`;
}
