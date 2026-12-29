// The trip in plain words: where to, how long is left, when you'll arrive.
// Only shows what it's given; the trip screen does the fetching.
import { Text, View } from "react-native";
import { Note, Row, colors } from "@/components/ui";
import type { TripView } from "@/lib/api";
import { minutes } from "@/lib/minutes";
import { isLive } from "@/lib/tripStep";

export function TripStatus({ trip }: { trip: TripView }) {
  const live = isLive(trip);
  // Allows for the time since Google's last update.
  const seconds = trip.remainingSeconds;
  const moving = live && seconds != null;
  const metres = trip.latest?.remainingDistanceMeters;

  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.muted, fontSize: 14 }}>{describe(trip, live)}</Text>
      {moving && (
        <Text style={{ color: colors.text, fontSize: 34, fontWeight: "700" }}>
          {minutes(seconds * 1000)} left
        </Text>
      )}
      {/* A place id means nothing to a person, so only show a written address. */}
      {trip.destination.destination && <Row label="Going to" value={trip.destination.destination} />}
      {moving && <Row label="Arriving about" value={clock(Date.now() + seconds * 1000)} />}
      {moving && typeof metres === "number" && (
        <Row label="Distance left" value={`${(metres / 1000).toFixed(1)} km`} />
      )}
      {trip.state === "ARRIVED" && trip.latest && (
        <Row label="Arrived at" value={clock(Date.parse(trip.latest.observedAt))} />
      )}
      {moving && trip.mode !== "drive" && <Note>Times from Google Maps</Note>}
    </View>
  );
}

function describe({ state, mode }: TripView, live: boolean): string {
  if (state === "ARRIVED") return "You've arrived";
  if (!live) return "This trip has ended";
  if (state === "NEW" && mode !== "drive") return "Waiting for your location";
  if (state === "NEW") return "Waiting for you to start navigation in Maps";
  if (state === "ENROUTE") return "On the way";
  return "Navigation is paused in Maps";
}

function clock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
