// The trip in plain words: where to, how long is left, when you'll arrive.
// Only shows what it's given; the Drive tab does the fetching.
import type { ReactNode } from "react";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Note, Row, colors } from "@/components/ui";
import { errorText, formatSeconds, type ApiResult, type TravelMode, type TripView } from "@/lib/api";

type Props = {
  tripResult: ApiResult<TripView> | null;
  /** False once the trip has finished or is too old to follow. */
  live: boolean;
  /** Extra controls for testing, shown with the details. */
  children?: ReactNode;
};

export function TripStatus({ tripResult, live, children }: Props) {
  const [details, setDetails] = useState(false);
  const trip = tripResult?.ok ? (tripResult.body as TripView) : null;

  return (
    <>
      {trip ? <Summary trip={trip} live={live} /> : <Missing result={tripResult} />}
      <Button
        title={details ? "Hide details" : "Show details"}
        onPress={() => setDetails(!details)}
        secondary
      />
      {details && trip && (
        <View style={{ gap: 6 }}>
          <Row label="Trip" value={trip.tripId.slice(0, 8)} />
          <Row label="State" value={trip.state} />
          {/* Google lets us keep past estimates for driving only. */}
          {trip.mode === "drive" && (
            <>
              <Row label="First estimate" value={formatSeconds(trip.baseline?.remainingSeconds)} />
              <Row label="Latest estimate" value={formatSeconds(trip.latest?.remainingSeconds)} />
              <Row label="Updates from Google" value={String(trip.history.length)} />
            </>
          )}
          <Row label="Time left now" value={formatSeconds(trip.remainingSeconds)} />
        </View>
      )}
      {details && children}
    </>
  );
}

function Summary({ trip, live }: { trip: TripView; live: boolean }) {
  const { latest } = trip;
  const metres = latest?.remainingDistanceMeters;
  const arrived = trip.state === "ARRIVED";
  // Allows for the time since Google's last update.
  const seconds = trip.remainingSeconds;
  const moving = live && seconds != null;

  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 14 }}>{describe(trip.state, trip.mode, live)}</Text>
      {moving && (
        <Text style={{ color: colors.text, fontSize: 32, fontWeight: "700" }}>
          {minutes(seconds)} left
        </Text>
      )}
      {/* A place id means nothing to a person, so only show a written address. */}
      {trip.destination.destination && <Row label="Going to" value={trip.destination.destination} />}
      {moving && <Row label="Arriving about" value={clock(Date.now() + seconds * 1000)} />}
      {moving && typeof metres === "number" && (
        <Row label="Distance left" value={`${(metres / 1000).toFixed(1)} km`} />
      )}
      {arrived && latest && <Row label="Arrived at" value={clock(Date.parse(latest.observedAt))} />}
      {moving && trip.mode !== "drive" && <Note>Times from Google Maps</Note>}
      {live && latest && trip.mode === "drive" && <Row label="Last update" value={clock(Date.parse(latest.observedAt))} />}
    </View>
  );
}

function Missing({ result }: { result: ApiResult<TripView> | null }) {
  if (!result) return <Note>Checking for a trip…</Note>;
  if (result.status === 404) return <Note>No trip yet. Create one above to get started.</Note>;
  return <Note>Couldn&apos;t load the trip: {errorText(result)}</Note>;
}

function describe(state: string, mode: TravelMode, live: boolean): string {
  if (state === "ARRIVED") return "You've arrived";
  if (!live) return "This trip has ended";
  if (state === "NEW" && mode !== "drive") return "Waiting for your location";
  if (state === "NEW") return "Waiting for you to start navigation in Maps";
  if (state === "ENROUTE") return "On the way";
  if (state === "SUSPENDED") return "Navigation is paused in Maps";
  return "Following your trip";
}

/** "under a minute", "12 min" or "1 h 5 min". */
function minutes(seconds: number): string {
  if (seconds < 60) return "under a minute";
  const total = Math.round(seconds / 60);
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)} h ${total % 60} min`;
}

function clock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
