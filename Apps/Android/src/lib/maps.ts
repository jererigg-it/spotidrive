// Opens Google Maps with a Navigation Connect trip.
//
// Google requires EXTRA_REFERRER_NAME = "android-app://<verified package>" on
// the launch intent, otherwise trip-token authentication fails. That is why
// this must run in a development build (in Expo Go the app would be Expo Go).
//
// Limitation: expo-intent-launcher can't call Intent.setPackage() (its
// `packageName` param is only used together with `className`), so Android
// picks the handler for the https://www.google.com/maps/... URL itself.
// With Google Maps installed that is normally Maps. If Google rejects the
// referrer or Maps isn't chosen, replace this with a small local Kotlin
// module that mirrors Google's sample (setPackage + EXTRA_REFERRER_NAME).
import Constants from "expo-constants";
import { startActivityAsync } from "expo-intent-launcher";

export const ANDROID_PACKAGE = "com.jererigg.spotidrive";

// Intent.FLAG_ACTIVITY_NEW_TASK. Without it Android treats Maps as one of our
// own screens and stacks it on top of SpotiDrive, so there's only one app to
// switch to. With it, Maps opens as its own app and SpotiDrive stays put.
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;

/** Resolves as soon as Maps opens, not when the driver comes back. */
export async function launchNavigation(launchUrl: string) {
  return startActivityAsync("android.intent.action.VIEW", {
    data: launchUrl,
    flags: FLAG_ACTIVITY_NEW_TASK,
    extra: {
      "android.intent.extra.REFERRER_NAME": `android-app://${ANDROID_PACKAGE}`,
    },
  });
}

/** The package this build was compiled with, to sanity-check the referrer. */
export function builtPackage(): string | undefined {
  return Constants.expoConfig?.android?.package;
}
