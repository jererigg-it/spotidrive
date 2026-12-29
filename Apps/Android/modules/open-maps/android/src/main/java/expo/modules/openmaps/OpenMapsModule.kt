package expo.modules.openmaps

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Opens a link in Google Maps, as its own app, without waiting for a reply. */
class OpenMapsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OpenMaps")

    Function("open") { url: String ->
      val activity = appContext.throwingActivity
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .setPackage("com.google.android.apps.maps")
        // Its own app to switch to, not a screen stacked on top of ours.
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // Google checks this against the trip's token.
        .putExtra(Intent.EXTRA_REFERRER_NAME, "android-app://${activity.packageName}")
      try {
        activity.startActivity(intent)
      } catch (e: ActivityNotFoundException) {
        throw MapsMissingException(e)
      }
    }
  }
}

private class MapsMissingException(cause: Throwable) :
  CodedException("Google Maps isn't installed or is turned off", cause)
