// Opens Google Maps with a trip.
//
// Google requires EXTRA_REFERRER_NAME = "android-app://<verified package>" on
// the launch intent, otherwise trip-token authentication fails. That is why
// this must run in a development build (in Expo Go the app would be Expo Go).
//
// It uses our own small module (modules/open-maps). expo-intent-launcher waits
// for a reply from Maps and could miss it, after which it refused to open Maps
// again until the app was restarted.
import Constants from "expo-constants";
import OpenMaps from "../../modules/open-maps";

export const ANDROID_PACKAGE = "com.jererigg.spotidrive";

/** Throws if Maps can't be opened. */
export async function launchNavigation(launchUrl: string) {
  OpenMaps.open(launchUrl);
}

/** The package this build was compiled with, to sanity-check the referrer. */
export function builtPackage(): string | undefined {
  return Constants.expoConfig?.android?.package;
}
