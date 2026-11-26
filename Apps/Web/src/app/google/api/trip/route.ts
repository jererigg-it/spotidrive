// POST /google/api/trip
// Body: { "destination": "address or lat,lng" } or { "placeId": "ChIJ..." }
// Creates a Navigation Connect trip and returns the URL the Android app must
// open in Google Maps (with EXTRA_REFERRER_NAME set to our package).
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { buildLaunchUrl, timestampToIso } from "@/app/google/util/eta";
import { createTrip, errorResponse, stateName } from "@/app/google/util/navconnect";
import { startPolling } from "@/app/google/util/poller";
import { createRecord } from "@/app/google/util/tripStore";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const b = (body ?? {}) as { destination?: unknown; placeId?: unknown };
  const placeId = typeof b.placeId === "string" ? b.placeId.trim() : "";
  const destination = typeof b.destination === "string" ? b.destination.trim() : "";
  if (!placeId === !destination) {
    return NextResponse.json(
      { error: "Provide exactly one of 'destination' or 'placeId'" },
      { status: 400 },
    );
  }
  const dest = placeId ? { placeId } : { destination };

  const tripId = randomUUID();
  try {
    const trip = await createTrip(tripId);
    const token = trip.authToken?.token;
    if (!trip.name || !token) {
      return NextResponse.json(
        { error: "Google created the trip but returned no name/token" },
        { status: 502 },
      );
    }
    const launchUrl = buildLaunchUrl(dest, token);
    await createRecord({
      tripId,
      name: trip.name,
      createdAt: new Date().toISOString(),
      destination: dest,
      launchUrl,
      tokenExpiresAt: timestampToIso(trip.authToken?.expireTime),
      baseline: null,
      events: [],
      lastState: stateName(trip),
    });
    // Keep recording ETA updates server-side while the phone is in Maps.
    await startPolling(tripId);
    return NextResponse.json(
      { tripId, launchUrl, tokenExpiresAt: timestampToIso(trip.authToken?.expireTime) },
      { status: 201 },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
