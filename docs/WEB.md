# Web version (Vercel)

A temporary website build of the app, installable to the home screen as a PWA.

- Hosting: Vercel, project root `app/` (see `app/vercel.json`). Build: `npx expo export --platform web` -> `dist/`.
- PWA: `app/public/index.html` (iPhone home-screen tags), `app/public/manifest.webmanifest`, icons in `app/public/icons/`.
- Sign-in: browsers can't call Aeries portals directly (CORS, cookies), so the web app sends portal requests
  through `app/api/aeries.ts`, a serverless relay (logic in `app/src/core/portal-proxy.ts`):
  - only `https://*.aeries.net` is reachable, on every redirect hop; requests must come from the site itself
  - nothing is logged or stored; the portal's session cookies go back to the browser and live in tab memory
  - the password is kept in tab memory only (`src/storage/secure.web.ts`): closing the app means signing in again
- Tradeoff: on the web, students' passwords pass through the server we run. On the phone app they never do.
- Not on the web: Google/Microsoft sign-in, widgets, Live Activities, background refresh, push, Face ID lock.
  Portals on a district's own domain (not `*.aeries.net`) are refused by the relay.

## Add to home screen
- iPhone (Safari): Share button -> Add to Home Screen -> Add.
- Android (Chrome): menu (three dots) -> Add to Home screen / Install app.
