package expo.modules.portalcookies

import android.net.Uri
import android.webkit.CookieManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Reads the school portal's cookies for to-do sync (see modules/portal-cookies/README.md).
// React Native's networking and the web view both keep cookies in CookieManager, so there is one set.
class PortalCookiesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PortalCookies")

    AsyncFunction("get") { url: String ->
      val empty = mapOf("http" to emptyMap<String, String>(), "web" to emptyMap<String, String>())
      val uri = Uri.parse(url)
      val host = uri.host?.lowercase() ?: return@AsyncFunction empty
      if (uri.scheme != "https" || !host.endsWith(".aeries.net")) return@AsyncFunction empty
      val header = CookieManager.getInstance().getCookie(url) ?: return@AsyncFunction empty
      val jar = mutableMapOf<String, String>()
      for (part in header.split(";")) {
        val eq = part.indexOf('=')
        if (eq <= 0) continue
        jar[part.substring(0, eq).trim()] = part.substring(eq + 1).trim()
      }
      mapOf("http" to jar, "web" to emptyMap<String, String>())
    }
  }
}
