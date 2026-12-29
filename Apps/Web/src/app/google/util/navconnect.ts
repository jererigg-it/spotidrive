// Server-only wrapper around the Navigation Connect client.
// Auth: Application Default Credentials. Locally that is
//   gcloud auth application-default login --impersonate-service-account=navigationconnect@sptidrive.iam.gserviceaccount.com
// No key file is used or needed.
import { NavConnectServiceClient, protos } from "@google-cloud/navconnect";
import { NextResponse } from "next/server";

type Trip = protos.google.maps.navconnect.v1.ITrip;

let client: NavConnectServiceClient | null = null;
function getClient(): NavConnectServiceClient {
  client ??= new NavConnectServiceClient();
  return client;
}

/** An access token from the same sign-in, for Google's other APIs. */
export async function googleToken(): Promise<string> {
  const token = await getClient().auth.getAccessToken();
  if (!token) throw new Error("Not signed in to Google");
  return token;
}

export class ConfigError extends Error {}

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new ConfigError(`Missing env var ${name} (see Apps/Web/.env.example)`);
  return v;
}

/**
 * Creates a trip with the default TripConfig (Pro SKU).
 * Deliberately does NOT enable high-frequency updates, remaining-route or
 * route-deviation reporting: those switch billing to the Enterprise SKU.
 */
export async function createTrip(tripId: string): Promise<Trip> {
  const [trip] = await getClient().createTrip({
    parent: `projects/${env("GOOGLE_CLOUD_PROJECT")}`,
    tripId,
    trip: { androidAppId: env("ANDROID_PACKAGE_NAME") },
  });
  return trip;
}

export async function getTrip(name: string): Promise<Trip> {
  const [trip] = await getClient().getTrip({ name });
  return trip;
}

/** Normalises the enum, which may come back as a number or its name. */
export function stateName(trip: Trip): string {
  const s = trip.state;
  if (typeof s === "number") {
    return protos.google.maps.navconnect.v1.Trip.State[s] ?? String(s);
  }
  return s ?? "STATE_UNSPECIFIED";
}

/** Maps gRPC / config errors to distinct HTTP statuses (no catch-all 400). */
export function errorResponse(e: unknown): NextResponse {
  if (e instanceof ConfigError) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  const err = e as { code?: number; details?: string; message?: string };
  const detail = err.details || err.message || "Unknown error";
  const byCode: Record<number, [number, string]> = {
    3: [502, "Google rejected the request (INVALID_ARGUMENT)"],
    5: [404, "Trip not found at Google"],
    6: [409, "Trip already exists"],
    7: [403, "Permission denied by Google (IAM, or app not verified for Navigation Connect)"],
    8: [429, "Google quota exhausted"],
    14: [503, "Google service unavailable"],
    16: [401, "Not authenticated to Google: run the ADC impersonation login (see PROGRESS.md)"],
  };
  const hit = typeof err.code === "number" ? byCode[err.code] : undefined;
  // Auth library failures (no ADC configured) have no gRPC code.
  if (!hit && /default credentials|could not load the default/i.test(detail)) {
    return NextResponse.json(
      { error: byCode[16][1], detail },
      { status: 401 },
    );
  }
  const [status, error] = hit ?? [502, "Upstream error from Google"];
  console.error("[navconnect]", err.code, detail);
  return NextResponse.json({ error, detail }, { status });
}
