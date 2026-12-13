# Nudge server (Cloudflare Worker)

Optional. Sends a silent push to each registered phone about once an hour so iOS and Android
wake the app to refresh grades in the background. The phone does all the portal work.

It runs as a **Cloudflare Worker** on the free plan (no card): an HTTP API the app registers
with, plus a cron trigger that runs every minute and nudges the devices that are due. Device
tokens live in a **D1** database. Nothing to host or keep running.

**Stores:** push token, platform, created / last-seen / last-nudged timestamps, a failure counter.
**Never sees:** names, districts, credentials, grades. Bodies, tokens and IPs are never logged.

## First-time setup (on your Mac, in Terminal)

You need a free Cloudflare account (sign up at dash.cloudflare.com, no card) and the Firebase
key file in this folder (`firebase-service-account.json`, git-ignored).

```sh
cd ~/Projects/open-grades/nudge-server
npm install
npx wrangler login                                   # opens the browser; click Allow
npx wrangler d1 create open-grades-nudge             # prints a database_id
#   -> paste that id into wrangler.toml where it says REPLACE_WITH_ID_FROM_wrangler_d1_create
npx wrangler d1 migrations apply open-grades-nudge --remote
npx wrangler secret put FCM_SERVICE_ACCOUNT < firebase-service-account.json
npx wrangler deploy                                  # prints https://open-grades-nudge.<you>.workers.dev
curl https://open-grades-nudge.<you>.workers.dev/healthz   # -> ok
```

The first `wrangler deploy` may ask you to pick a `workers.dev` subdomain; any name works.
Put the printed URL in the app's nudge server setting.

Later, for iPhones (needs a paid Apple Developer account and an APNs `.p8` key):

```sh
npx wrangler secret put APNS_KEY < AuthKey_XXXXXXXXXX.p8
npx wrangler secret put APNS_KEY_ID      # the 10 characters in the file name
npx wrangler secret put APNS_TEAM_ID     # top right of developer.apple.com
# and set APNS_PRODUCTION = "true" in wrangler.toml for TestFlight / App Store builds, then:
npx wrangler deploy
```

Watch it work: `npx wrangler tail` shows each cron pass (`nudge pass: ok=… retry=…`).

## API

| Method | Path | Body | Result |
|---|---|---|---|
| `POST` | `/v1/devices` | `{"token": "...", "platform": "ios" \| "android"}` | `204`, or `400` / `401` / `413` / `415` / `429` / `503` |
| `DELETE` | `/v1/devices` | `{"token": "..."}` | `204` whether or not it existed |
| `GET` | `/healthz` | | `200 ok` |

`Content-Type: application/json` is required and bodies are capped at 8 KB. The token goes in the
body, never the URL. If the `APP_KEY` secret is set, requests need a matching `x-app-key` header.

The app (`app/src/push/nudge.ts`) registers after sign-in, re-registers at most once a day and
whenever the OS rotates the token, and unregisters on sign-out. Devices that stop re-registering
are deleted after `STALE_DAYS`.

## How the cron pass works

Every minute: read up to 40 devices whose next nudge is due, send to them 6 at a time, then write
all results and prune stale devices and old rate-limit rows in one D1 batch. After a successful push
the next one is due in `NUDGE_INTERVAL_MINUTES` ±10%. Failures back off 2, 4, 8... minutes up to
the interval. Tokens APNs or FCM report as dead are deleted. The APNs provider JWT (reused for
50 minutes, as Apple requires) and the FCM access token are cached in D1 between runs.

Free-plan limits this is built around: 50 subrequests per run (40 pushes + at most 8 others,
covered by a test), 100,000 D1 row writes a day. That's roughly 2,400 devices at one nudge an
hour; `MAX_DEVICES` (default 5,000) caps registrations. Beyond that, the $5/month Workers plan
lifts the limits without code changes (raise the batch size in `src/scheduler.ts`).

- **iOS:** `apns-push-type: background`, `apns-priority: 5`, payload `{"aps":{"content-available":1}}`, expires after one interval.
- **Android:** FCM HTTP v1 data-only message `{"nudge":"1"}`, TTL one interval, `FCM_PRIORITY` (default `normal`).

## Config

Non-secret settings are `[vars]` in `wrangler.toml`. Secrets are set with `npx wrangler secret put`
and are encrypted by Cloudflare; none are in the repo (`*.p8`, `*service-account*.json`,
`*firebase-adminsdk*.json`, `.dev.vars` are git-ignored).

## Development

```sh
npm test                      # node:test, all mocked; D1 is simulated with node:sqlite
npm run typecheck
npx wrangler d1 migrations apply open-grades-nudge --local
npm run dev                   # local Worker; trigger cron with: curl "localhost:8787/__scheduled?cron=*+*+*+*+*"
```

## Security notes

- Registration is open by design (there are no accounts). The worst an abuser can do is make the
  Worker send contentless wake-ups to tokens, which only work for genuine tokens of this app.
  Limits: per-client rate limit, `MAX_DEVICES` cap, strict token formats, no extra fields, stale
  pruning, optional `APP_KEY` (a speed bump, since it ships inside the app).
- Client IPs come from `CF-Connecting-IP`, which clients can't spoof, and are stored only as a
  salted SHA-256 in a per-minute counter that's deleted after two minutes.
- Unregister needs the token itself; the answer never reveals whether a token was registered.
- The FCM OAuth assertion is only ever sent to `oauth2.googleapis.com`, whatever the key file says.
- Errors are logged by type only; no tokens, bodies or IPs reach the logs.
