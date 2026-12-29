// POST /google/api/trip
// Body (exactly one of):
//   { "destination": "address or lat,lng" }
//   { "placeId": "ChIJ..." }
//   { "shared": "<text shared from Google Maps or Waze>" }   (Share to SpotiDrive)
//   { "mode": "walk" | "bicycle" | "transit", "from": { lat, lng, accuracy, speed } }
// can be added; without it the trip is driven.
// Driving creates a Navigation Connect trip for this user and returns the URL the Android app must
// open in Google Maps (with EXTRA_REFERRER_NAME set to our package).
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { withUser } from "@/app/account/util/withUser";
import { buildLaunchUrl, timestampToIso } from "@/app/google/util/eta";
import { readFix } from "@/app/google/util/fix";
import { createTrip, errorResponse, stateName } from "@/app/google/util/navconnect";
import { startPolling } from "@/app/google/util/poller";
import { isRouteMode } from "@/app/google/util/routePlan";
import { NoRouteError, startRouteTrip } from "@/app/google/util/routeTrips";
import { ShareError, resolveShared } from "@/app/google/util/shareResolve";
import { createRecord } from "@/app/google/util/tripStore";

const MAX_SHARED_CHARS = 2_000;

export const POST = withUser(async (user, request) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const b = (body ?? {}) as Record<"destination" | "placeId" | "shared" | "mode" | "from", unknown>;
  const mode = b.mode ?? "drive";
  if (mode !== "drive" && !isRouteMode(mode)) {
    return NextResponse.json({ error: "Unknown way of travelling" }, { status: 400 });
  }
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const placeId = str(b.placeId);
  let destination = str(b.destination);
  const shared = str(b.shared);
  if ([placeId, destination, shared].filter(Boolean).length !== 1) {
    return NextResponse.json(
      { error: "Provide exactly one of 'destination', 'placeId' or 'shared'" },
      { status: 400 },
    );
  }

  let resolvedFrom: string | null = null;
  if (shared) {
    if (shared.length > MAX_SHARED_CHARS) {
      return NextResponse.json({ error: "Shared text is too long" }, { status: 400 });
    }
    try {
      const r = await resolveShared(shared);
      destination = r.destination;
      resolvedFrom = r.source;
    } catch (e) {
      if (e instanceof ShareError) {
        return NextResponse.json({ error: e.message }, { status: 422 });
      }
      console.error("[share] resolve failed", e);
      return NextResponse.json({ error: "Couldn't resolve the shared link" }, { status: 502 });
    }
  }
  const dest = placeId ? { placeId } : { destination };

  if (mode !== "drive") {
    const from = readFix(b.from);
    if (!from) return NextResponse.json({ error: "This trip needs your location" }, { status: 400 });
    try {
      const trip = await startRouteTrip(user.id, mode, dest, from);
      return NextResponse.json({ ...trip, tokenExpiresAt: null, destination: dest, resolvedFrom }, { status: 201 });
    } catch (e) {
      if (e instanceof NoRouteError) return NextResponse.json({ error: e.message }, { status: 422 });
      console.error("[route] start failed", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "Google couldn't plan the trip. Try again." }, { status: 502 });
    }
  }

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
    await createRecord(user.id, {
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
      {
        tripId,
        launchUrl,
        tokenExpiresAt: timestampToIso(trip.authToken?.expireTime),
        destination: dest,
        resolvedFrom,
      },
      { status: 201 },
    );
  } catch (e) {
    return errorResponse(e);
  }
});
