// Starts a trip, however it's made: the trip screen and the Share screen both use this.
import { errorText, google, type CreateTripResponse, type TravelMode } from "@/lib/api";
import { follow, stopFollowing, whereAmI } from "@/lib/tripLocation";

/** What was typed, or the text shared from Maps or Waze. */
export type Where = { destination: string } | { shared: string };

/** Throws an Error with a message for the user if the trip can't start. */
export async function startTrip(baseUrl: string, where: Where, mode: TravelMode): Promise<CreateTripResponse> {
  const from = mode === "drive" ? undefined : await whereAmI();
  const res = await google.createTrip(baseUrl, { ...where, mode, from });
  if (!res.ok || !res.body || typeof res.body !== "object") throw new Error(errorText(res));
  if (mode === "drive") await stopFollowing(); // Maps reports this one itself
  else await follow(res.body.tripId);
  return res.body;
}
