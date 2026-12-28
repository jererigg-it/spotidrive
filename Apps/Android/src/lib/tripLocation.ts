// Shares this phone's location with the server during a walking, cycling or
// transit trip, so it can work out the time left. Google Maps doesn't report
// those trips the way it does driving.
//
// Android keeps it going with Maps in front or the screen off, and shows a
// notification for as long as it does. Because it starts while the app is open,
// "While using the app" is all the permission it needs.
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { PermissionsAndroid, Platform } from "react-native";
import { google, setPhoneKey, type Fix } from "@/lib/api";
import { APP_NAME } from "@/lib/appName";
import { loadSession } from "@/lib/settings";

const TASK = "trip-location";
const STORED_AS = "followed-trip";
const EVERY_MS = 20_000; // the server asks Google about once a minute

const toFix = ({ coords }: Location.LocationObject): Fix => ({
  lat: coords.latitude,
  lng: coords.longitude,
  accuracy: coords.accuracy,
  speed: coords.speed,
});

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  const latest = data?.locations?.at(-1);
  if (error || !latest) return;
  const [tripId, session] = await Promise.all([SecureStore.getItemAsync(STORED_AS), loadSession()]);
  if (!tripId || !session) return stopFollowing(); // ended, or signed out

  setPhoneKey(session.key, session.baseUrl); // no screen has done this if Android woke us
  const res = await google.sendLocation(session.baseUrl, tripId, toFix(latest));
  // No signal or a server hiccup: the next one is only seconds away.
  if (res.status === 0 || res.status >= 500) return;
  const state = (res.body as { state?: string } | null)?.state;
  if (!res.ok || (state !== "NEW" && state !== "ENROUTE")) await stopFollowing(tripId);
});

/** The trip being followed since the app started. */
let following: string | null = null;

/** Keeps sharing the location until the trip ends. Only works while the app is open. */
export async function follow(tripId: string) {
  if (following === tripId) return;
  await SecureStore.setItemAsync(STORED_AS, tripId);
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: EVERY_MS,
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: "Following your trip",
      notificationBody: "Sharing your location until you arrive or end the trip.",
    },
  });
  following = tripId;
}

/** Stops sharing. Given a trip, only if that's still the one being followed. */
export async function stopFollowing(tripId?: string) {
  if (tripId && (await SecureStore.getItemAsync(STORED_AS)) !== tripId) return;
  following = null;
  await SecureStore.deleteItemAsync(STORED_AS);
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

export async function mayUseLocation() {
  return (await Location.getForegroundPermissionsAsync()).granted;
}

/** Asks for permission if needed, then says where the phone is. Throws if it can't. */
export async function whereAmI(): Promise<Fix> {
  const { granted, android } = await Location.requestForegroundPermissionsAsync();
  if (!granted) {
    throw new Error(`This kind of trip needs your location. Allow it for ${APP_NAME} in Android's settings.`);
  }
  if (android?.accuracy === "coarse") {
    throw new Error(`This kind of trip needs your precise location. Turn that on for ${APP_NAME} in Android's settings.`);
  }
  // Only so the notification can be seen: sharing works, and Android lists it, either way.
  if (Platform.OS === "android" && Platform.Version >= 33) {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 30_000, requiredAccuracy: 50 });
  if (recent) return toFix(recent);
  const now = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(async (e) => {
      // Android offers to turn location on; this is for when they say no.
      if (await Location.hasServicesEnabledAsync()) throw e;
      throw new Error("Your phone's location is turned off. Turn it on and try again.");
    }),
    new Promise<null>((resolve) => setTimeout(resolve, 20_000, null)),
  ]);
  if (!now) throw new Error("Couldn't find your location. Try again nearer a window or outside.");
  return toFix(now);
}
