// POST /google/api/trip/{id}/location { lat, lng, accuracy, speed }
// The phone's position during a walking, cycling or transit trip, a few times a
// minute. Answers { state, remainingSeconds }; the phone stops sharing its
// location once the state is anything but NEW or ENROUTE.
import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { isTripId } from "@/app/google/util/eta";
import { readFix } from "@/app/google/util/fix";
import { endRouteTrip, latestReading, trackTrip } from "@/app/google/util/routeTrips";
import { ownTripId, readRecord } from "@/app/google/util/tripStore";

type Context = { params: Promise<{ id: string }> };

export const POST = withUser(async (user, request, { params }: Context) => {
  const { id: raw } = await params;
  const id = isTripId(raw) ? await ownTripId(user.id, raw) : null;
  const rec = id ? await readRecord(id) : null;
  if (!rec?.mode) return NextResponse.json({ error: "Unknown trip" }, { status: 404 });

  const fix = readFix(await request.json().catch(() => null));
  if (!fix) return NextResponse.json({ error: "Needs lat and lng" }, { status: 400 });

  // A newer trip has replaced this one: nothing should follow it any more.
  const replaced = (await ownTripId(user.id, "latest")) !== rec.tripId;
  const now = replaced ? await endRouteTrip(rec.tripId, rec) : await trackTrip(rec, fix);
  return NextResponse.json({
    state: now.lastState,
    remainingSeconds: latestReading(now)?.remainingSeconds ?? null,
  });
});
