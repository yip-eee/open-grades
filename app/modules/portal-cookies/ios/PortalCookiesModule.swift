import ExpoModulesCore
import WebKit

// Reads the school portal's cookies for to-do sync (see ../README.md). Only https://*.aeries.net.
public class PortalCookiesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PortalCookies")

    AsyncFunction("get") { (urlString: String, promise: Promise) in
      guard let url = URL(string: urlString), url.scheme == "https",
            let host = url.host?.lowercased(), host.hasSuffix(".aeries.net") else {
        promise.resolve(["http": [String: String](), "web": [String: String]()])
        return
      }
      var http: [String: String] = [:]
      for cookie in HTTPCookieStorage.shared.cookies(for: url) ?? [] {
        http[cookie.name] = cookie.value
      }
      DispatchQueue.main.async {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
          var web: [String: String] = [:]
          for cookie in cookies where PortalCookiesModule.matches(cookie, host: host, path: url.path) {
            web[cookie.name] = cookie.value
          }
          promise.resolve(["http": http, "web": web])
        }
      }
    }
  }

  static func matches(_ cookie: HTTPCookie, host: String, path: String) -> Bool {
    if let expires = cookie.expiresDate, expires < Date() { return false }
    var domain = cookie.domain.lowercased()
    if domain.hasPrefix(".") { domain.removeFirst() }
    let domainOk = host == domain || host.hasSuffix("." + domain)
    let cookiePath = cookie.path.isEmpty ? "/" : cookie.path
    let pathOk = (path.isEmpty ? "/" : path).hasPrefix(cookiePath)
    return domainOk && pathOk
  }
}
