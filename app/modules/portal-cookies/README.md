# portal-cookies (local Expo module, iOS + Android)

Reads the school portal's session cookies so to-do sync can prove which student is signed in
(see `src/sync/todo-sync.ts` and `src/server/sync-auth.ts`). Only `https://*.aeries.net` URLs are
answered; anything else returns no cookies.

- iOS: the app's shared `HTTPCookieStorage` (plain sign-in requests) and the default `WKWebsiteDataStore`
  (the Google / Microsoft sign-in web view) are returned separately, because either can hold the live session.
- Android: React Native's networking and the web view share `android.webkit.CookieManager`, so there is one set.

The cookies are only sent to our own `/api/sync/link`, which uses them for one portal request and forgets them.
